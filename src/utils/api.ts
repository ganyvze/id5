import { DEFAULT_GAME_CONFIG } from '../config/defaultGameConfig';
import type { GameConfig } from '../types/game';
import { validateGameConfig } from './deduction';
import { loadStoredConfig, resetStoredConfig, saveStoredConfig } from './storage';

export type StorageMode = 'd1' | 'demo';

export interface AuthStatusResponse {
  mode: StorageMode;
  passwordConfigured: boolean;
  canClaimPassword: boolean;
  envPasswordSet: boolean;
  offlineFallback?: boolean;
}

export interface ConfigFetchResult {
  mode: StorageMode;
  config: GameConfig;
  updatedAt: string;
}

export interface AuthVerifyResult {
  ok: boolean;
  token?: string;
  mode?: StorageMode;
  error?: string;
}

export interface ConfigSaveResult {
  ok: boolean;
  mode: StorageMode;
  config: GameConfig;
  error?: string;
  unauthorized?: boolean;
}

const REQUEST_TIMEOUT_MS = 4000;

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function safeParseJson<T>(res: Response): Promise<T | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchConfigFromServer(): Promise<ConfigFetchResult> {
  try {
    const res = await fetchWithTimeout('/api/config', { method: 'GET' });
    if (!res.ok) throw new Error('API unavailable');
    const data = await safeParseJson<{
      mode?: StorageMode;
      config?: unknown;
      updatedAt?: string;
    }>(res);
    if (!data) throw new Error('Invalid JSON response');

    if (data.mode === 'd1') {
      const check = validateGameConfig(data.config);
      if (check.valid && check.config) {
        saveStoredConfig(check.config);
        return {
          mode: 'd1',
          config: check.config,
          updatedAt: data.updatedAt ?? check.config.updatedAt,
        };
      }
      return {
        mode: 'd1',
        config: DEFAULT_GAME_CONFIG,
        updatedAt: DEFAULT_GAME_CONFIG.updatedAt,
      };
    }

    // 后端返回演示模式（例如 AI Studio 预览）：优先保留本地演示修改
    const localConfig = loadStoredConfig();
    return {
      mode: 'demo',
      config: localConfig,
      updatedAt: localConfig.updatedAt,
    };
  } catch {
    // 无法连接后端或 D1 时自动切换至本地演示模式
    const localConfig = loadStoredConfig();
    return {
      mode: 'demo',
      config: localConfig,
      updatedAt: localConfig.updatedAt,
    };
  }
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  try {
    const res = await fetchWithTimeout('/api/auth/status', { method: 'GET' });
    if (!res.ok) throw new Error('Auth status unavailable');
    const data = await safeParseJson<AuthStatusResponse>(res);
    if (!data) throw new Error('Invalid JSON response');
    return data;
  } catch {
    return {
      mode: 'demo',
      passwordConfigured: false,
      canClaimPassword: false,
      envPasswordSet: false,
      offlineFallback: true,
    };
  }
}

export async function verifySettingsPassword(password: string): Promise<AuthVerifyResult> {
  try {
    const res = await fetchWithTimeout('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await safeParseJson<{
      ok?: boolean;
      token?: string;
      mode?: StorageMode;
      error?: string;
    }>(res);
    if (!data) {
      return { ok: false, error: '当前环境未启用验证接口' };
    }
    if (!res.ok || !data.ok || !data.token) {
      return { ok: false, error: data.error || '密码错误' };
    }
    return { ok: true, token: data.token, mode: data.mode };
  } catch {
    return { ok: false, error: '网络请求失败，无法验证密码' };
  }
}

export async function setupInitialSettingsPassword(password: string): Promise<AuthVerifyResult> {
  try {
    const res = await fetchWithTimeout('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await safeParseJson<{
      ok?: boolean;
      token?: string;
      mode?: StorageMode;
      error?: string;
    }>(res);
    if (!data) {
      return { ok: false, error: '当前环境未启用初始化接口' };
    }
    if (!res.ok || !data.ok || !data.token) {
      return { ok: false, error: data.error || '初始化失败' };
    }
    return { ok: true, token: data.token, mode: data.mode };
  } catch {
    return { ok: false, error: '网络请求失败，无法初始化密码' };
  }
}

export async function saveConfigToServer(
  config: GameConfig,
  token: string | null,
  currentMode: StorageMode
): Promise<ConfigSaveResult> {
  saveStoredConfig(config);
  if (currentMode !== 'd1') {
    if (token) {
      try {
        await fetchWithTimeout('/api/config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ config }),
        });
      } catch {
        // 演示模式下忽略同步失败
      }
    }
    return { ok: true, mode: 'demo', config };
  }

  try {
    const res = await fetchWithTimeout('/api/config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ config }),
    });
    const data = await safeParseJson<{
      ok?: boolean;
      mode?: StorageMode;
      config?: GameConfig;
      error?: string;
    }>(res);
    if (res.status === 401) {
      return { ok: false, mode: 'd1', config, error: '登录已过期，请重新输入密码', unauthorized: true };
    }
    if (!res.ok || !data?.ok) {
      return { ok: false, mode: 'd1', config, error: data?.error || '保存到数据库失败' };
    }
    return { ok: true, mode: 'd1', config: data.config ?? config };
  } catch {
    return { ok: true, mode: 'demo', config };
  }
}

export async function resetConfigOnServer(
  token: string | null,
  currentMode: StorageMode
): Promise<ConfigSaveResult> {
  resetStoredConfig();
  if (currentMode !== 'd1') {
    if (token) {
      try {
        await fetchWithTimeout('/api/config', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // 演示模式下忽略同步失败
      }
    }
    return { ok: true, mode: 'demo', config: DEFAULT_GAME_CONFIG };
  }

  try {
    const res = await fetchWithTimeout('/api/config', {
      method: 'DELETE',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    const data = await safeParseJson<{
      ok?: boolean;
      config?: GameConfig;
      error?: string;
    }>(res);
    if (res.status === 401) {
      return {
        ok: false,
        mode: 'd1',
        config: DEFAULT_GAME_CONFIG,
        error: '登录已过期，请重新输入密码',
        unauthorized: true,
      };
    }
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        mode: 'd1',
        config: DEFAULT_GAME_CONFIG,
        error: data?.error || '重置数据库配置失败',
      };
    }
    return { ok: true, mode: 'd1', config: data.config ?? DEFAULT_GAME_CONFIG };
  } catch {
    return { ok: true, mode: 'demo', config: DEFAULT_GAME_CONFIG };
  }
}
