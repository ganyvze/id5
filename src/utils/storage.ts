import { DEFAULT_GAME_CONFIG } from '../config/defaultGameConfig';
import type { GameConfig } from '../types/game';
import { validateGameConfig } from './deduction';

const CONFIG_KEY = 'idv_tactical_game_config_v1';
const THEME_KEY = 'idv_tactical_theme_v2';
const PREFS_KEY = 'idv_tactical_prefs_v1';

export interface UserPreferences {
  speechEnabled: boolean;
}

export function loadStoredConfig(): GameConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_GAME_CONFIG;
    const parsed = JSON.parse(raw);
    const result = validateGameConfig(parsed);
    if (result.valid && result.config) {
      return result.config;
    }
  } catch {
    // 回退到默认配置
  }
  return DEFAULT_GAME_CONFIG;
}

export function saveStoredConfig(config: GameConfig): void {
  window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function resetStoredConfig(): void {
  window.localStorage.removeItem(CONFIG_KEY);
}

export type ThemePreference = 'light' | 'dark' | 'system';

export function loadThemePreference(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveThemePreference(theme: ThemePreference): void {
  window.localStorage.setItem(THEME_KEY, theme);
}

export function loadUserPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { speechEnabled: true };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      speechEnabled: typeof parsed.speechEnabled === 'boolean' ? parsed.speechEnabled : true,
    };
  } catch {
    return { speechEnabled: true };
  }
}

export function saveUserPreferences(prefs: UserPreferences): void {
  window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}
