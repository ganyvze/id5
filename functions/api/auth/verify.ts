import {
  constantTimeEqual,
  createSessionToken,
  getActiveCredential,
  jsonResponse,
  verifyPasswordHash,
} from '../../_lib/security';
import type { PagesContext } from '../../_lib/types';

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  const { request, env } = context;

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return jsonResponse({ ok: false, error: '请求格式无效' }, 400);
  }

  const submitted = typeof body.password === 'string' ? body.password : '';
  if (!submitted) {
    return jsonResponse({ ok: false, error: '请输入密码' }, 400);
  }

  const { envPassword, storedHash, signingSecret } = await getActiveCredential(env);

  if (!envPassword && !storedHash) {
    return jsonResponse(
      { ok: false, error: '尚未配置管理密码，请先设置 SETTINGS_PASSWORD 或完成初始化' },
      409
    );
  }

  let matched = false;
  if (envPassword) {
    matched = constantTimeEqual(submitted, envPassword);
  } else if (storedHash) {
    matched = await verifyPasswordHash(submitted, storedHash);
  }

  if (!matched || !signingSecret) {
    return jsonResponse({ ok: false, error: '密码错误' }, 401);
  }

  const { token, expiresAt } = await createSessionToken(signingSecret);
  return jsonResponse({
    ok: true,
    token,
    expiresAt,
    mode: env.DB ? 'd1' : 'demo',
  });
};
