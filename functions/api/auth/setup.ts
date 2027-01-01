import {
  createSessionToken,
  ensureD1Tables,
  getActiveCredential,
  hashPassword,
  isMissingTableError,
  jsonResponse,
} from '../../_lib/security';
import type { PagesContext } from '../../_lib/types';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ ok: false, error: '当前处于演示模式，未连接 D1 数据库' }, 400);
  }

  const { envPassword, storedHash } = await getActiveCredential(env);
  if (envPassword) {
    return jsonResponse({ ok: false, error: '已通过环境变量 SETTINGS_PASSWORD 配置密码' }, 409);
  }
  if (storedHash) {
    return jsonResponse({ ok: false, error: '管理密码已完成初始化，请直接登录' }, 409);
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return jsonResponse({ ok: false, error: '请求格式无效' }, 400);
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 6) {
    return jsonResponse({ ok: false, error: '管理密码长度至少需要 6 位' }, 400);
  }

  const hashed = await hashPassword(password);
  const now = new Date().toISOString();

  const writeHash = async () => {
    await env.DB!.prepare(
      'INSERT OR IGNORE INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)'
    )
      .bind('settings_password_hash', hashed, now)
      .run();
  };

  try {
    try {
      await writeHash();
    } catch (firstErr) {
      if (isMissingTableError(firstErr)) {
        await ensureD1Tables(env.DB);
        await writeHash();
      } else {
        throw firstErr;
      }
    }
  } catch (err) {
    console.error('Failed to initialize password hash in D1:', err);
    return jsonResponse({ ok: false, error: '写入管理密码失败，请检查 D1 数据库配置' }, 500);
  }

  const updated = await getActiveCredential(env);
  if (updated.storedHash !== hashed || !updated.signingSecret) {
    return jsonResponse({ ok: false, error: '管理密码已被其他请求初始化，请直接输入密码登录' }, 409);
  }

  const { token, expiresAt } = await createSessionToken(updated.signingSecret);
  return jsonResponse({
    ok: true,
    token,
    expiresAt,
    mode: 'd1',
  });
};
