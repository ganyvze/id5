import { DEFAULT_GAME_CONFIG } from '../../src/config/defaultGameConfig';
import { validateGameConfig } from '../../src/utils/deduction';
import {
  ensureD1Tables,
  extractBearerToken,
  getActiveCredential,
  isMissingTableError,
  jsonResponse,
  verifySessionToken,
} from '../_lib/security';
import type { PagesContext } from '../_lib/types';

const CONFIG_ROW_ID = 'active';

function formatSafeDbError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (/no such table/i.test(raw)) {
    return `${fallback}：数据库表尚未初始化`;
  }
  if (/readonly|read-only/i.test(raw)) {
    return `${fallback}：数据库当前为只读状态`;
  }
  if (/SQLITE_TOOBIG|too big|limit/i.test(raw)) {
    return `${fallback}：配置数据超过单条存储上限`;
  }
  return fallback;
}

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const { env } = context;

  if (!env.DB) {
    return jsonResponse({
      mode: 'demo',
      config: DEFAULT_GAME_CONFIG,
      updatedAt: DEFAULT_GAME_CONFIG.updatedAt,
    });
  }

  try {
    const row = await env.DB.prepare(
      'SELECT payload, updated_at FROM app_config WHERE id = ?'
    )
      .bind(CONFIG_ROW_ID)
      .first<{ payload: string; updated_at: string }>();

    if (!row) {
      return jsonResponse({
        mode: 'd1',
        config: DEFAULT_GAME_CONFIG,
        updatedAt: DEFAULT_GAME_CONFIG.updatedAt,
      });
    }

    const parsed = JSON.parse(row.payload);
    const check = validateGameConfig(parsed);
    if (check.valid && check.config) {
      return jsonResponse({
        mode: 'd1',
        config: check.config,
        updatedAt: row.updated_at,
      });
    }

    return jsonResponse({
      mode: 'd1',
      config: DEFAULT_GAME_CONFIG,
      updatedAt: DEFAULT_GAME_CONFIG.updatedAt,
    });
  } catch (err) {
    if (isMissingTableError(err)) {
      try {
        await ensureD1Tables(env.DB);
        return jsonResponse({
          mode: 'd1',
          config: DEFAULT_GAME_CONFIG,
          updatedAt: DEFAULT_GAME_CONFIG.updatedAt,
        });
      } catch (initErr) {
        console.error('Failed to auto-initialize D1 tables on GET:', initErr);
      }
    }
    return jsonResponse({
      mode: 'demo',
      config: DEFAULT_GAME_CONFIG,
      updatedAt: DEFAULT_GAME_CONFIG.updatedAt,
    });
  }
};

export const onRequestPut = async (context: PagesContext): Promise<Response> => {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, error: '当前未连接 D1 数据库，请使用演示模式保存' }, 503);
  }

  const token = extractBearerToken(request);
  const { signingSecret } = await getActiveCredential(env);
  if (!token || !signingSecret || !(await verifySessionToken(token, signingSecret))) {
    return jsonResponse({ ok: false, error: '未授权或登录已过期，请重新验证密码' }, 401);
  }

  let body: { config?: unknown };
  try {
    body = (await request.json()) as { config?: unknown };
  } catch {
    return jsonResponse({ ok: false, error: '请求体 JSON 格式无效' }, 400);
  }

  const candidate = body.config ?? body;
  const check = validateGameConfig(candidate);
  if (!check.valid || !check.config) {
    return jsonResponse(
      { ok: false, error: check.errors.join('；') || '配置校验未通过' },
      400
    );
  }

  const now = new Date().toISOString();
  const payload = JSON.stringify(check.config);

  const upsert = async () => {
    await env.DB!.prepare(
      'INSERT OR REPLACE INTO app_config (id, payload, updated_at) VALUES (?, ?, ?)'
    )
      .bind(CONFIG_ROW_ID, payload, now)
      .run();
  };

  try {
    try {
      await upsert();
    } catch (firstErr) {
      if (isMissingTableError(firstErr)) {
        await ensureD1Tables(env.DB);
        await upsert();
      } else {
        throw firstErr;
      }
    }
  } catch (err) {
    console.error('Failed to save config to D1:', err);
    return jsonResponse(
      { ok: false, error: formatSafeDbError(err, '保存到数据库失败') },
      500
    );
  }

  return jsonResponse({
    ok: true,
    mode: 'd1',
    config: check.config,
    updatedAt: now,
  });
};

export const onRequestDelete = async (context: PagesContext): Promise<Response> => {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, error: '当前未连接 D1 数据库' }, 503);
  }

  const token = extractBearerToken(request);
  const { signingSecret } = await getActiveCredential(env);
  if (!token || !signingSecret || !(await verifySessionToken(token, signingSecret))) {
    return jsonResponse({ ok: false, error: '未授权或登录已过期，请重新验证密码' }, 401);
  }

  const remove = async () => {
    await env.DB!.prepare('DELETE FROM app_config WHERE id = ?')
      .bind(CONFIG_ROW_ID)
      .run();
  };

  try {
    try {
      await remove();
    } catch (firstErr) {
      if (isMissingTableError(firstErr)) {
        await ensureD1Tables(env.DB);
      } else {
        throw firstErr;
      }
    }
  } catch (err) {
    console.error('Failed to reset config in D1:', err);
    return jsonResponse(
      { ok: false, error: formatSafeDbError(err, '重置数据库配置失败') },
      500
    );
  }

  return jsonResponse({
    ok: true,
    mode: 'd1',
    config: DEFAULT_GAME_CONFIG,
    updatedAt: DEFAULT_GAME_CONFIG.updatedAt,
  });
};
