import { getActiveCredential, jsonResponse } from '../../_lib/security';
import type { PagesContext } from '../../_lib/types';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const { env } = context;
  const hasDb = Boolean(env.DB);
  const { envPassword, storedHash } = await getActiveCredential(env);
  const passwordConfigured = Boolean(envPassword || storedHash);

  return jsonResponse({
    mode: hasDb ? 'd1' : 'demo',
    passwordConfigured,
    canClaimPassword: hasDb && !envPassword && !storedHash,
    envPasswordSet: Boolean(envPassword),
  });
};
