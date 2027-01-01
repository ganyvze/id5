import { useRef, useState } from 'react';
import { Download, RotateCcw, Save, Upload } from 'lucide-react';
import type { GameConfig } from '../types/game';
import { validateGameConfig } from '../utils/deduction';

import type { ThemePreference } from '../utils/storage';

interface SaveActionResult {
  ok: boolean;
  error?: string;
}

interface ConfigEditorProps {
  config: GameConfig;
  theme: ThemePreference;
  speechEnabled: boolean;
  onChangeTheme: (theme: ThemePreference) => void;
  onChangeSpeechEnabled: (enabled: boolean) => void;
  onSaveConfig: (nextConfig: GameConfig) => Promise<SaveActionResult> | SaveActionResult | void;
  onResetConfig: () => Promise<SaveActionResult> | SaveActionResult | void;
}

type EditorTab = 'general' | 'traits' | 'hunters' | 'survivors' | 'maps' | 'json';

export function ConfigEditor({
  config,
  theme,
  speechEnabled,
  onChangeTheme,
  onChangeSpeechEnabled,
  onSaveConfig,
  onResetConfig,
}: ConfigEditorProps) {
  const [tab, setTab] = useState<EditorTab>('general');
  const [draft, setDraft] = useState<GameConfig>(() => structuredClone(config));
  const [jsonText, setJsonText] = useState<string>(() => JSON.stringify(config, null, 2));
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncDraft = (next: GameConfig) => {
    setDraft(next);
    setJsonText(JSON.stringify(next, null, 2));
    setFeedback(null);
  };

  const handleSaveVisual = async () => {
    const updated: GameConfig = {
      ...draft,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    const res = validateGameConfig(updated);
    if (!res.valid) {
      setFeedback({ kind: 'error', text: res.errors.join('；') });
      return;
    }
    setBusy(true);
    const saveRes = await onSaveConfig(updated);
    setBusy(false);
    if (saveRes && !saveRes.ok) {
      setFeedback({ kind: 'error', text: saveRes.error || '保存失败' });
      return;
    }
    setJsonText(JSON.stringify(updated, null, 2));
    setFeedback({ kind: 'success', text: '已保存并立即生效。' });
  };

  const handleSaveJson = async () => {
    try {
      const parsed = JSON.parse(jsonText);
      const res = validateGameConfig(parsed);
      if (!res.valid || !res.config) {
        setFeedback({ kind: 'error', text: res.errors.join('；') });
        return;
      }
      const stamped: GameConfig = {
        ...res.config,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      setBusy(true);
      const saveRes = await onSaveConfig(stamped);
      setBusy(false);
      if (saveRes && !saveRes.ok) {
        setFeedback({ kind: 'error', text: saveRes.error || '保存失败' });
        return;
      }
      setDraft(structuredClone(stamped));
      setJsonText(JSON.stringify(stamped, null, 2));
      setFeedback({ kind: 'success', text: 'JSON 配置已校验并保存。' });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: `JSON 格式错误：${err instanceof Error ? err.message : '未知错误'}`,
      });
    }
  };

  const handleExport = () => {
    const content = tab === 'json' ? jsonText : JSON.stringify(draft, null, 2);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `identity-v-config-${draft.configVersion}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ kind: 'success', text: '已导出 JSON 配置文件。' });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = validateGameConfig(parsed);
        if (!res.valid || !res.config) {
          setFeedback({ kind: 'error', text: `导入失败：${res.errors.join('；')}` });
          return;
        }
        setBusy(true);
        const saveRes = await onSaveConfig(res.config);
        setBusy(false);
        if (saveRes && !saveRes.ok) {
          setFeedback({ kind: 'error', text: saveRes.error || '导入保存失败' });
          return;
        }
        syncDraft(res.config);
        setFeedback({ kind: 'success', text: `已导入「${file.name}」。` });
      } catch {
        setFeedback({ kind: 'error', text: '导入失败：文件内容不是有效的 JSON。' });
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const tabs: { id: EditorTab; label: string }[] = [
    { id: 'general', label: '基础设置' },
    { id: 'traits', label: '辅助特质' },
    { id: 'hunters', label: '监管者' },
    { id: 'survivors', label: '求生者' },
    { id: 'maps', label: '地图' },
    { id: 'json', label: 'JSON 配置' },
  ];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {/* 顶部标签与操作 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'json') {
                  setJsonText(JSON.stringify(draft, null, 2));
                }
                setTab(item.id);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-60 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            导入
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            导出
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const resetRes = await onResetConfig();
              setBusy(false);
              if (resetRes && !resetRes.ok) {
                setFeedback({ kind: 'error', text: resetRes.error || '重置失败' });
                return;
              }
              setFeedback({ kind: 'success', text: '已恢复默认配置。' });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-60 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            重置
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={tab === 'json' ? handleSaveJson : handleSaveVisual}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-contrast)] transition-opacity hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? '保存中...' : '保存'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
            feedback.kind === 'success'
              ? 'border-[var(--status-ready)]/30 bg-[var(--status-ready-soft)] text-[var(--status-ready)]'
              : 'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 基础设置 */}
      {tab === 'general' && (
        <div className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div>
              <h3 className="text-sm font-medium text-[var(--text-primary)]">外观主题</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">切换浅色、深色或跟随系统</p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                aria-pressed={theme === 'light'}
                onClick={() => onChangeTheme('light')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  theme === 'light'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                浅色
              </button>
              <button
                type="button"
                aria-pressed={theme === 'dark'}
                onClick={() => onChangeTheme('dark')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  theme === 'dark'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                深色
              </button>
              <button
                type="button"
                aria-pressed={theme === 'system'}
                onClick={() => onChangeTheme('system')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  theme === 'system'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                跟随系统
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div>
              <h3 className="text-sm font-medium text-[var(--text-primary)]">语音播报提醒</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">技能即将就绪与冷却完成时自动语音提示</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={speechEnabled}
              onClick={() => onChangeSpeechEnabled(!speechEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                speechEnabled ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-[var(--accent-contrast)] transition-transform ${
                  speechEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div>
              <h3 className="text-sm font-medium text-[var(--text-primary)]">默认提前提醒（秒）</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">冷却归零前多少秒提前发出提示</p>
            </div>
            <input
              type="number"
              min={0}
              max={60}
              aria-label="默认提前提醒"
              value={draft.defaultAlertBeforeSeconds}
              onChange={(e) =>
                syncDraft({
                  ...draft,
                  defaultAlertBeforeSeconds: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="font-mono-num w-24 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-right text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>
      )}

      {/* 辅助特质 */}
      {tab === 'traits' && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                <th className="py-3 pr-3 font-medium">特质</th>
                <th className="py-3 px-3 font-medium">冷却（秒）</th>
                <th className="py-3 px-3 font-medium">开局（秒）</th>
                <th className="py-3 px-3 font-medium">提前提醒（秒）</th>
                <th className="py-3 pl-3 font-medium">语音关键词</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {draft.traits.map((trait, idx) => (
                <tr key={trait.id}>
                  <td className="py-3 pr-3 font-medium text-[var(--text-primary)]">{trait.name}</td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      min={1}
                      aria-label={`${trait.name} 冷却时间`}
                      value={trait.cooldown}
                      onChange={(e) => {
                        const traits = [...draft.traits];
                        traits[idx] = { ...trait, cooldown: Math.max(1, Number(e.target.value) || 1) };
                        syncDraft({ ...draft, traits });
                      }}
                      className="font-mono-num w-20 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      min={0}
                      aria-label={`${trait.name} 开局冷却`}
                      value={trait.initialCooldown}
                      onChange={(e) => {
                        const traits = [...draft.traits];
                        traits[idx] = { ...trait, initialCooldown: Math.max(0, Number(e.target.value) || 0) };
                        syncDraft({ ...draft, traits });
                      }}
                      className="font-mono-num w-20 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      min={0}
                      aria-label={`${trait.name} 提前提醒`}
                      value={trait.alertBefore}
                      onChange={(e) => {
                        const traits = [...draft.traits];
                        traits[idx] = { ...trait, alertBefore: Math.max(0, Number(e.target.value) || 0) };
                        syncDraft({ ...draft, traits });
                      }}
                      className="font-mono-num w-20 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                  </td>
                  <td className="py-3 pl-3">
                    <input
                      type="text"
                      aria-label={`${trait.name} 语音关键词`}
                      value={trait.aliases.join(', ')}
                      onChange={(e) => {
                        const traits = [...draft.traits];
                        traits[idx] = {
                          ...trait,
                          aliases: e.target.value
                            .split(/[,，]/)
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        syncDraft({ ...draft, traits });
                      }}
                      className="w-full min-w-[140px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 监管者技能 */}
      {tab === 'hunters' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {draft.hunters.map((hunter, hIdx) => (
            <div
              key={hunter.id}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
            >
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">{hunter.name}</h3>
                <span className="text-xs text-[var(--text-muted)]">{hunter.archetype}</span>
              </div>
              <div className="flex flex-col gap-2">
                {hunter.skills.map((skill, sIdx) => (
                  <div key={skill.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-[var(--text-secondary)]">{skill.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        开局
                        <input
                          type="number"
                          min={0}
                          aria-label={`${hunter.name} ${skill.name} 开局冷却`}
                          value={skill.initialCooldown ?? 0}
                          onChange={(e) => {
                            const hunters = [...draft.hunters];
                            const skills = [...hunter.skills];
                            skills[sIdx] = { ...skill, initialCooldown: Math.max(0, Number(e.target.value) || 0) };
                            hunters[hIdx] = { ...hunter, skills };
                            syncDraft({ ...draft, hunters });
                          }}
                          className="font-mono-num w-14 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-1 text-right text-xs text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        常规
                        <input
                          type="number"
                          min={1}
                          aria-label={`${hunter.name} ${skill.name} 冷却`}
                          value={skill.cooldown}
                          onChange={(e) => {
                            const hunters = [...draft.hunters];
                            const skills = [...hunter.skills];
                            skills[sIdx] = { ...skill, cooldown: Math.max(1, Number(e.target.value) || 1) };
                            hunters[hIdx] = { ...hunter, skills };
                            syncDraft({ ...draft, hunters });
                          }}
                          className="font-mono-num w-14 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-1 text-right text-xs text-[var(--text-primary)]"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 求生者技能 */}
      {tab === 'survivors' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {draft.survivors.map((survivor, sIdx) => (
            <div
              key={survivor.id}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
            >
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">{survivor.name}</h3>
                <span className="text-xs text-[var(--text-muted)]">{survivor.role}</span>
              </div>
              <div className="flex flex-col gap-2">
                {survivor.skills.map((skill, kIdx) => (
                  <div key={skill.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-[var(--text-secondary)]">{skill.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        开局
                        <input
                          type="number"
                          min={0}
                          aria-label={`${survivor.name} ${skill.name} 开局冷却`}
                          value={skill.initialCooldown ?? 0}
                          onChange={(e) => {
                            const survivors = [...draft.survivors];
                            const skills = [...survivor.skills];
                            skills[kIdx] = { ...skill, initialCooldown: Math.max(0, Number(e.target.value) || 0) };
                            survivors[sIdx] = { ...survivor, skills };
                            syncDraft({ ...draft, survivors });
                          }}
                          className="font-mono-num w-14 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-1 text-right text-xs text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        常规
                        <input
                          type="number"
                          min={1}
                          aria-label={`${survivor.name} ${skill.name} 冷却`}
                          value={skill.cooldown}
                          onChange={(e) => {
                            const survivors = [...draft.survivors];
                            const skills = [...survivor.skills];
                            skills[kIdx] = { ...skill, cooldown: Math.max(1, Number(e.target.value) || 1) };
                            survivors[sIdx] = { ...survivor, skills };
                            syncDraft({ ...draft, survivors });
                          }}
                          className="font-mono-num w-14 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-1 text-right text-xs text-[var(--text-primary)]"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 地图刷点 */}
      {tab === 'maps' && (
        <div className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5">
          {draft.maps.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs">
              <div>
                <div className="text-sm font-medium text-[var(--text-primary)]">{m.name}</div>
                <p className="mt-0.5 text-[var(--text-muted)]">{m.description}</p>
              </div>
              <span className="font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                {m.cipherPoints.length} 点 · {m.cipherPresets.length} 模板
              </span>
            </div>
          ))}
        </div>
      )}

      {/* JSON 源码 */}
      {tab === 'json' && (
        <div className="flex flex-col gap-2">
          <label htmlFor="raw-config-json" className="text-xs text-[var(--text-muted)]">
            直接编辑 JSON 配置文件，点击右上角“保存”校验并生效。
          </label>
          <textarea
            id="raw-config-json"
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            spellCheck={false}
            className="font-mono-num min-h-[440px] w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs leading-relaxed text-[var(--text-primary)]"
          />
        </div>
      )}
    </div>
  );
}
