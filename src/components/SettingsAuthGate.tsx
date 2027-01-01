import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import {
  setupInitialSettingsPassword,
  verifySettingsPassword,
  type AuthStatusResponse,
  type StorageMode,
} from '../utils/api';

interface SettingsAuthGateProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (token: string, mode?: StorageMode) => void;
}

export function SettingsAuthGate({ authStatus, onAuthenticated }: SettingsAuthGateProps) {
  const isSetupMode = authStatus.canClaimPassword;
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isSetupMode) {
      if (password.length < 6) {
        setError('管理密码长度至少需要 6 位');
        return;
      }
      if (password !== confirmPassword) {
        setError('两次输入的密码不一致');
        return;
      }
      setSubmitting(true);
      const res = await setupInitialSettingsPassword(password);
      setSubmitting(false);
      if (!res.ok || !res.token) {
        setError(res.error || '初始化密码失败');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(res.token, res.mode);
      return;
    }

    if (!password) {
      setError('请输入管理密码');
      return;
    }

    setSubmitting(true);
    const res = await verifySettingsPassword(password);
    setSubmitting(false);
    if (!res.ok || !res.token) {
      setError(res.error || '密码错误');
      return;
    }
    setPassword('');
    onAuthenticated(res.token, res.mode);
  };

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center justify-center py-12 sm:py-20">
      <div className="w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-7">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--text-primary)]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-base font-semibold text-[var(--text-primary)]">
            {isSetupMode ? '初始化管理密码' : '输入设置密码'}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
            {isSetupMode
              ? '当前未检测到环境变量 SETTINGS_PASSWORD，请先设置管理密码。后续部署建议在环境变量中配置 SETTINGS_PASSWORD。'
              : authStatus.passwordConfigured
                ? '设置页面已受密码保护，请输入管理密码后继续。'
                : '尚未配置管理密码，请先设置环境变量 SETTINGS_PASSWORD。'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="settings-password-input"
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              {isSetupMode ? '设置管理密码（至少 6 位）' : '管理密码'}
            </label>
            <div className="relative">
              <input
                id="settings-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={isSetupMode ? '请输入新密码' : '请输入密码'}
                disabled={submitting}
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 pr-10 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              />
              <button
                type="button"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {isSetupMode && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="settings-password-confirm"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                确认密码
              </label>
              <input
                id="settings-password-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="再次输入密码"
                disabled={submitting}
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-[var(--status-danger)]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {submitting
              ? '验证中...'
              : isSetupMode
                ? '设置并进入'
                : '验证并进入'}
          </button>
        </form>
      </div>
    </div>
  );
}
