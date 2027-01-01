import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  constantTimeEqual,
  createSessionToken,
  hashPassword,
  verifyPasswordHash,
  verifySessionToken,
} from './functions/_lib/security';
import { DEFAULT_GAME_CONFIG } from './src/config/defaultGameConfig';
import type { GameConfig } from './src/types/game';
import { validateGameConfig } from './src/utils/deduction';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// 演示模式内存状态（AI Studio 预览未连接 Cloudflare D1 时自动使用）
let demoConfig: GameConfig = structuredClone(DEFAULT_GAME_CONFIG);
let demoUpdatedAt: string = DEFAULT_GAME_CONFIG.updatedAt;
let claimedPasswordHash: string | null = null;
const ephemeralSessionSecret = crypto.randomBytes(32).toString('hex');

function getEnvPassword(): string | null {
  const raw = process.env.SETTINGS_PASSWORD;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
}

function getSigningSecret(): string {
  const raw = process.env.SESSION_SECRET;
  if (typeof raw === 'string' && raw.trim().length > 0) return raw;
  return ephemeralSessionSecret;
}

function extractBearer(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

async function requireSettingsAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const token = extractBearer(req);
  if (!token || !(await verifySessionToken(token, getSigningSecret()))) {
    res.status(401).json({ ok: false, error: '未授权或登录已过期，请重新验证密码' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // 认证状态（绝不返回密码或哈希）
  app.get('/api/auth/status', (_req, res) => {
    const envPassword = getEnvPassword();
    res.json({
      mode: 'demo',
      passwordConfigured: Boolean(envPassword || claimedPasswordHash),
      canClaimPassword: !envPassword && !claimedPasswordHash,
      envPasswordSet: Boolean(envPassword),
    });
  });

  // 首次运行初始化管理密码（仅当未配置 SETTINGS_PASSWORD 且尚未初始化时可用）
  app.post('/api/auth/setup', async (req, res) => {
    const envPassword = getEnvPassword();
    if (envPassword) {
      res.status(409).json({ ok: false, error: '已通过环境变量 SETTINGS_PASSWORD 配置密码' });
      return;
    }
    if (claimedPasswordHash) {
      res.status(409).json({ ok: false, error: '管理密码已完成初始化，请直接登录' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6) {
      res.status(400).json({ ok: false, error: '管理密码长度至少需要 6 位' });
      return;
    }

    claimedPasswordHash = await hashPassword(password);
    const { token, expiresAt } = await createSessionToken(getSigningSecret());
    res.json({
      ok: true,
      token,
      expiresAt,
      mode: 'demo',
    });
  });

  // 验证设置密码
  app.post('/api/auth/verify', async (req, res) => {
    const submitted = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!submitted) {
      res.status(400).json({ ok: false, error: '请输入密码' });
      return;
    }

    const envPassword = getEnvPassword();
    if (!envPassword && !claimedPasswordHash) {
      res.status(409).json({
        ok: false,
        error: '尚未配置管理密码，请先设置 SETTINGS_PASSWORD 或完成初始化',
      });
      return;
    }

    let matched = false;
    if (envPassword) {
      matched = constantTimeEqual(submitted, envPassword);
    } else if (claimedPasswordHash) {
      matched = await verifyPasswordHash(submitted, claimedPasswordHash);
    }

    if (!matched) {
      res.status(401).json({ ok: false, error: '密码错误' });
      return;
    }

    const { token, expiresAt } = await createSessionToken(getSigningSecret());
    res.json({
      ok: true,
      token,
      expiresAt,
      mode: 'demo',
    });
  });

  // 读取配置（公开，预览服务返回演示模式标记）
  app.get('/api/config', (_req, res) => {
    res.json({
      mode: 'demo',
      config: demoConfig,
      updatedAt: demoUpdatedAt,
    });
  });

  // 保存配置（需 Bearer Token）
  app.put('/api/config', requireSettingsAuth, (req, res) => {
    const candidate = req.body?.config ?? req.body;
    const check = validateGameConfig(candidate);
    if (!check.valid || !check.config) {
      res.status(400).json({ ok: false, error: check.errors.join('；') || '配置校验未通过' });
      return;
    }
    demoConfig = check.config;
    demoUpdatedAt = new Date().toISOString();
    res.json({
      ok: true,
      mode: 'demo',
      config: demoConfig,
      updatedAt: demoUpdatedAt,
    });
  });

  // 重置配置（需 Bearer Token）
  app.delete('/api/config', requireSettingsAuth, (_req, res) => {
    demoConfig = structuredClone(DEFAULT_GAME_CONFIG);
    demoUpdatedAt = DEFAULT_GAME_CONFIG.updatedAt;
    res.json({
      ok: true,
      mode: 'demo',
      config: demoConfig,
      updatedAt: demoUpdatedAt,
    });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ ok: false, error: 'Not Found' });
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT} (mode: demo/preview)`);
  });
}

startServer();
