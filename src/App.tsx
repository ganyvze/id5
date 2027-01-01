import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Mic,
  MicOff,
  Pause,
  Play,
  Settings,
  X,
} from 'lucide-react';
import { BanPredictionBoard } from './components/BanPredictionBoard';
import { CipherMapBoard } from './components/CipherMapBoard';
import { ConfigEditor } from './components/ConfigEditor';
import { CooldownPanel } from './components/CooldownPanel';
import { MapSelect } from './components/MapSelect';
import { SettingsAuthGate } from './components/SettingsAuthGate';
import { useVoiceRecognition } from './hooks/useVoiceRecognition';
import type {
  ActiveTimer,
  AppStage,
  CipherMarkState,
  GameConfig,
} from './types/game';
import {
  fetchAuthStatus,
  fetchConfigFromServer,
  resetConfigOnServer,
  saveConfigToServer,
  type AuthStatusResponse,
  type StorageMode,
} from './utils/api';
import { playAlertChime, speakChinese } from './utils/audioAlert';
import {
  deduceCipherSpawns,
  formatMatchTime,
  predictHuntersFromBans,
} from './utils/deduction';
import {
  loadStoredConfig,
  loadThemePreference,
  loadUserPreferences,
  saveThemePreference,
  saveUserPreferences,
  type ThemePreference,
} from './utils/storage';
import { parseVoiceCommands } from './utils/voiceParser';

const SPAWN_CYCLE: CipherMarkState[] = ['unknown', 'present', 'absent'];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export default function App() {
  const [config, setConfig] = useState<GameConfig>(() => loadStoredConfig());
  const [storageMode, setStorageMode] = useState<StorageMode>('demo');
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());
  const [prefs, setPrefs] = useState(() => loadUserPreferences());

  // 设置密码认证态（令牌仅驻留内存，绝不写入 localStorage/sessionStorage）
  const [settingsToken, setSettingsToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  // 核心流程状态：home -> (ban?) -> match，settings 可从主页进入并返回
  const [stage, setStage] = useState<AppStage>('home');
  const [returnStage, setReturnStage] = useState<AppStage>('home');

  // 首页核心选择（仅求生者模式）
  const [hasBans, setHasBans] = useState<boolean>(true);

  // 对局状态
  const [selectedMapId, setSelectedMapId] = useState<string>(
    () => config.maps[0]?.id ?? 'arms_factory'
  );
  const [cooldownPhase, setCooldownPhase] = useState<'initial' | 'regular'>('initial');
  const [matchSeconds, setMatchSeconds] = useState(0);
  const [matchRunning, setMatchRunning] = useState(false);

  const [bannedHunterIds, setBannedHunterIds] = useState<string[]>([]);
  const [bannedSurvivorIds, setBannedSurvivorIds] = useState<string[]>([]);
  const [lockedHunterId, setLockedHunterId] = useState<string | null>(null);
  const [cipherMarksByMap, setCipherMarksByMap] = useState<Record<string, Record<string, CipherMarkState>>>({});
  const [activeTimers, setActiveTimers] = useState<ActiveTimer[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const matchSecondsRef = useRef(matchSeconds);
  const speechEnabledRef = useRef(prefs.speechEnabled);
  const stageRef = useRef(stage);
  useEffect(() => {
    matchSecondsRef.current = matchSeconds;
  }, [matchSeconds]);
  useEffect(() => {
    speechEnabledRef.current = prefs.speechEnabled;
  }, [prefs.speechEnabled]);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      if (isDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    applyTheme();
    saveThemePreference(theme);

    if (theme !== 'system') return;
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    saveUserPreferences(prefs);
  }, [prefs]);

  // 挂载时尝试读取 Cloudflare D1 数据库配置；不可达时自动回退至演示模式
  useEffect(() => {
    let active = true;
    fetchConfigFromServer().then((result) => {
      if (!active) return;
      setStorageMode(result.mode);
      setConfig(result.config);
      setSelectedMapId((prev) =>
        result.config.maps.some((m) => m.id === prev)
          ? prev
          : result.config.maps[0]?.id ?? 'arms_factory'
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const currentMap = useMemo(
    () => config.maps.find((m) => m.id === selectedMapId) ?? config.maps[0],
    [config.maps, selectedMapId]
  );
  const currentMarks = useMemo(
    () => cipherMarksByMap[currentMap.id] ?? {},
    [cipherMarksByMap, currentMap.id]
  );
  const cipherDeduction = useMemo(
    () => deduceCipherSpawns(currentMap, currentMarks),
    [currentMap, currentMarks]
  );
  const hunterPredictions = useMemo(
    () =>
      predictHuntersFromBans(config, {
        bannedHunterIds,
        bannedSurvivorIds,
        mapId: currentMap.id,
        legendary: hasBans,
      }),
    [config, bannedHunterIds, bannedSurvivorIds, currentMap.id, hasBans]
  );
  const lockedHunter = useMemo(
    () => config.hunters.find((h) => h.id === lockedHunterId) ?? null,
    [config.hunters, lockedHunterId]
  );

  // 1 秒全局计时
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (matchRunning) {
        setMatchSeconds((s) => s + 1);
      }

      setActiveTimers((prev) => {
        if (prev.length === 0) return prev;
        let changed = false;
        const notices: { kind: 'warn' | 'ready'; message: string }[] = [];

        const next = prev.map((t) => {
          if (t.paused || t.remainingSeconds <= 0) return t;
          changed = true;
          const remaining = Math.max(0, t.remainingSeconds - 1);
          let alertedReady = t.alertedReady;

          if (remaining === 0 && !alertedReady) {
            alertedReady = true;
            notices.push({ kind: 'ready', message: `${t.label}已就绪` });
          }
          return { ...t, remainingSeconds: remaining, alertedReady };
        });

        if (notices.length > 0) {
          const last = notices[notices.length - 1];
          playAlertChime(last.kind);
          speakChinese(last.message, speechEnabledRef.current);
          setToast(last.message);
        }

        return changed ? next : prev;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [matchRunning]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const openSettings = async () => {
    setReturnStage(stage === 'settings' ? 'home' : stage);
    setStage('settings');
    if (settingsToken) return;
    setAuthLoading(true);
    const status = await fetchAuthStatus();
    setAuthStatus(status);
    setStorageMode(status.mode);
    setAuthLoading(false);
  };

  const handleStartGame = () => {
    setMatchSeconds(0);
    setMatchRunning(false);
    setCooldownPhase('initial');
    setActiveTimers([]);
    setBannedHunterIds([]);
    setBannedSurvivorIds([]);
    setLockedHunterId(null);
    setCipherMarksByMap({});
    setStage(hasBans ? 'ban' : 'match');
  };

  const handleEnterMatch = () => {
    if (activeTimers.length === 0) {
      setCooldownPhase('initial');
    }
    setMatchRunning(true);
    setStage('match');
  };

  const handleTriggerTrait = useCallback(
    (
      traitId: string,
      forcePhase?: 'initial' | 'regular',
      customSeconds?: number,
      silent = false
    ) => {
      const trait = config.traits.find((t) => t.id === traitId);
      if (!trait) return;
      const phase = forcePhase ?? cooldownPhase;
      const useInitial = !customSeconds && phase === 'initial' && trait.initialCooldown > 0;
      const duration = customSeconds ?? (useInitial ? trait.initialCooldown : trait.cooldown);
      const baseLabel = customSeconds ? `${trait.name} +${duration}s` : trait.name;
      const newTimer: ActiveTimer = {
        id: makeId('t'),
        label: baseLabel,
        category: 'trait',
        sourceId: trait.id,
        totalSeconds: duration,
        remainingSeconds: duration,
        startedAtMatchSec: matchSecondsRef.current,
        startedAtRealMs: Date.now(),
        alertBefore: Math.min(trait.alertBefore, Math.max(0, duration - 1)),
        warnedBefore: false,
        alertedReady: false,
        paused: false,
      };
      setActiveTimers((prev) => [
        newTimer,
        ...prev.filter((item) => item.sourceId !== trait.id || item.category !== 'trait'),
      ]);
      setCooldownPhase('regular');
      if (!silent) {
        playAlertChime('record');
        speakChinese(`已记录${trait.name}，${duration}秒后提醒`, speechEnabledRef.current);
        setToast(`已记录 ${baseLabel}（${duration}s）`);
      }
    },
    [config.traits, cooldownPhase]
  );

  const handleTriggerSkill = useCallback(
    (
      ownerName: string,
      skillId: string,
      skillName: string,
      cooldown: number,
      initialCooldown: number,
      alertBefore: number,
      forcePhase?: 'initial' | 'regular',
      silent = false
    ) => {
      const phase = forcePhase ?? cooldownPhase;
      const useInitial = phase === 'initial' && initialCooldown > 0;
      const duration = useInitial ? initialCooldown : cooldown;
      const label = `${ownerName} · ${skillName}`;
      const newTimer: ActiveTimer = {
        id: makeId('s'),
        label,
        category: 'skill',
        sourceId: skillId,
        totalSeconds: duration,
        remainingSeconds: duration,
        startedAtMatchSec: matchSecondsRef.current,
        startedAtRealMs: Date.now(),
        alertBefore: Math.min(alertBefore, Math.max(0, duration - 1)),
        warnedBefore: false,
        alertedReady: false,
        paused: false,
      };
      setActiveTimers((prev) => [
        newTimer,
        ...prev.filter((item) => item.sourceId !== skillId || item.category !== 'skill'),
      ]);
      setCooldownPhase('regular');
      if (!silent) {
        playAlertChime('record');
        speakChinese(`已记录${skillName}，${duration}秒后就绪`, speechEnabledRef.current);
        setToast(`已记录 ${label}（${duration}s）`);
      }
    },
    [cooldownPhase]
  );

  const handleToggleTimerPause = useCallback((timerId: string) => {
    setActiveTimers((prev) => prev.map((t) => (t.id === timerId ? { ...t, paused: !t.paused } : t)));
  }, []);

  const handleRemoveTimer = useCallback((timerId: string) => {
    setActiveTimers((prev) => prev.filter((t) => t.id !== timerId));
  }, []);

  const setPointState = useCallback(
    (pointId: string, nextState: CipherMarkState) => {
      setCipherMarksByMap((prev) => {
        const nextMarks: Record<string, CipherMarkState> = {
          ...(prev[currentMap.id] ?? {}),
          [pointId]: nextState,
        };
        const deduced = deduceCipherSpawns(currentMap, nextMarks);
        if (deduced.status === 'locked' && deduced.matchingPresets[0]) {
          const preset = deduced.matchingPresets[0];
          const activeSet = new Set(preset.activePointIds);
          for (const pt of currentMap.cipherPoints) {
            if (!nextMarks[pt.id] || nextMarks[pt.id] === 'unknown') {
              nextMarks[pt.id] = activeSet.has(pt.id) ? 'present' : 'absent';
            }
          }
          const msg = `已锁定${preset.name}并补全剩余点位`;
          speakChinese(`已锁定${preset.name}`, speechEnabledRef.current);
          setToast(msg);
        }
        return { ...prev, [currentMap.id]: nextMarks };
      });
    },
    [currentMap]
  );

  const cyclePointState = useCallback(
    (pointId: string) => {
      const current = currentMarks[pointId] ?? 'unknown';
      const idx = SPAWN_CYCLE.indexOf(current);
      const next: CipherMarkState =
        idx === -1 ? 'unknown' : SPAWN_CYCLE[(idx + 1) % SPAWN_CYCLE.length];
      setPointState(pointId, next);
    },
    [currentMarks, setPointState]
  );

  const handleRightClickPoint = useCallback(
    (pointId: string) => {
      const current = currentMarks[pointId] ?? 'unknown';
      let next: CipherMarkState = 'legacy';
      if (current === 'legacy') next = 'decoded';
      else if (current === 'decoded') next = 'present';
      setPointState(pointId, next);
    },
    [currentMarks, setPointState]
  );

  const handleResetCiphers = useCallback(() => {
    setCipherMarksByMap((prev) => ({ ...prev, [currentMap.id]: {} }));
  }, [currentMap.id]);

  const handleAnnounceCiphers = useCallback(() => {
    if (cipherDeduction.status === 'locked' && cipherDeduction.matchingPresets[0]) {
      const names = currentMap.cipherPoints
        .filter((p) => cipherDeduction.confirmedSpawnIds.includes(p.id) && currentMarks[p.id] !== 'decoded')
        .map((p) => p.name);
      const text = `剩余电机：${names.join('、')}`;
      speakChinese(text, true);
      setToast(text);
      return;
    }
    const hint = cipherDeduction.recommendedNextPoint
      ? `优先确认${cipherDeduction.recommendedNextPoint.name}`
      : '请继续标记已知点位';
    const text = `匹配 ${cipherDeduction.matchingPresets.length} 套模板，${hint}`;
    speakChinese(text, true);
    setToast(text);
  }, [cipherDeduction, currentMap, currentMarks]);

  const handleToggleBanSurvivor = useCallback((survivorId: string) => {
    setBannedSurvivorIds((prev) =>
      prev.includes(survivorId) ? prev.filter((id) => id !== survivorId) : [...prev, survivorId]
    );
  }, []);

  const handleToggleBanHunter = useCallback((hunterId: string) => {
    setBannedHunterIds((prev) =>
      prev.includes(hunterId) ? prev.filter((id) => id !== hunterId) : [...prev, hunterId]
    );
  }, []);

  const handleVoiceCommand = useCallback(
    (rawText: string, alternatives?: string[]) => {
      const candidates = [rawText, ...(alternatives ?? [])].filter(
        (item, idx, arr) => Boolean(item) && arr.indexOf(item) === idx
      );
      const parseOptions = { preferBan: stageRef.current === 'ban' };

      // 从所有候选中挑选解析出有效指令数量最多的一条（数量相同时保留置信度更高的候选）
      let actions = parseVoiceCommands(rawText, config, currentMap, lockedHunterId, parseOptions);
      for (const candidate of candidates.slice(1)) {
        const parsed = parseVoiceCommands(
          candidate,
          config,
          currentMap,
          lockedHunterId,
          parseOptions
        );
        if (parsed.length > actions.length) {
          actions = parsed;
        }
      }

      if (actions.length === 0) {
        setToast(`未识别语音：${rawText}`);
        return;
      }

      const isBatch = actions.length > 1;
      const allSkills = [
        ...config.hunters.flatMap((h) => h.skills),
        ...config.survivors.flatMap((s) => s.skills),
      ];
      let hasTimerRecord = false;
      const summaries: string[] = [];

      for (const action of actions) {
        switch (action.type) {
          case 'trigger_trait':
            handleTriggerTrait(action.traitId, undefined, action.customSeconds, isBatch);
            hasTimerRecord = true;
            summaries.push(action.label);
            break;
          case 'trigger_skill': {
            const matched = allSkills.find((sk) => sk.id === action.skillId);
            handleTriggerSkill(
              action.ownerName,
              action.skillId,
              action.skillName,
              action.cooldown,
              matched?.initialCooldown ?? 0,
              action.alertBefore,
              undefined,
              isBatch
            );
            hasTimerRecord = true;
            summaries.push(action.skillName);
            break;
          }
          case 'add_reminder': {
            const newTimer: ActiveTimer = {
              id: makeId('r'),
              label: action.label,
              category: 'reminder',
              totalSeconds: action.seconds,
              remainingSeconds: action.seconds,
              startedAtMatchSec: matchSecondsRef.current,
              startedAtRealMs: Date.now(),
              alertBefore: action.seconds >= 20 ? config.defaultAlertBeforeSeconds : 0,
              warnedBefore: false,
              alertedReady: false,
              paused: false,
            };
            setActiveTimers((prev) => [newTimer, ...prev]);
            hasTimerRecord = true;
            if (!isBatch) {
              playAlertChime('record');
              speakChinese(`已设置${action.label}，${action.seconds}秒后提醒`, speechEnabledRef.current);
              setToast(`已设置 ${action.label}（${action.seconds}s）`);
            } else {
              summaries.push(action.label);
            }
            break;
          }
          case 'mark_cipher':
            setPointState(action.pointId, action.state);
            summaries.push(action.pointName);
            break;
          case 'reset_ciphers':
            handleResetCiphers();
            summaries.push('重置电机');
            break;
          case 'announce_ciphers':
            handleAnnounceCiphers();
            break;
          case 'ban_survivor':
            handleToggleBanSurvivor(action.survivorId);
            summaries.push(`禁${action.name}`);
            if (!isBatch) setToast(`已禁用：${action.name}`);
            break;
          case 'ban_hunter':
            handleToggleBanHunter(action.hunterId);
            summaries.push(`禁${action.name}`);
            if (!isBatch) setToast(`已禁用：${action.name}`);
            break;
          case 'lock_hunter':
            setLockedHunterId(action.hunterId);
            summaries.push(`锁定${action.name}`);
            if (!isBatch) setToast(`已锁定：${action.name}`);
            break;
          case 'match_control':
            if (action.action === 'start') setMatchRunning(true);
            else if (action.action === 'pause') setMatchRunning(false);
            else handleStartGame();
            break;
          default:
            break;
        }
      }

      if (isBatch) {
        if (hasTimerRecord) {
          playAlertChime('record');
        }
        speakChinese(`已记录${actions.length}项`, speechEnabledRef.current);
        setToast(`已执行 ${actions.length} 项：${summaries.join('、')}`);
      }
    },
    [
      config,
      currentMap,
      lockedHunterId,
      handleTriggerTrait,
      handleTriggerSkill,
      setPointState,
      handleResetCiphers,
      handleAnnounceCiphers,
      handleToggleBanSurvivor,
      handleToggleBanHunter,
    ]
  );

  const voice = useVoiceRecognition(handleVoiceCommand);

  const handleSaveConfig = async (nextConfig: GameConfig) => {
    const result = await saveConfigToServer(nextConfig, settingsToken, storageMode);
    setStorageMode(result.mode);
    if (result.unauthorized) {
      setSettingsToken(null);
      return { ok: false, error: result.error || '验证已过期，请重新输入密码' };
    }
    if (!result.ok) {
      return { ok: false, error: result.error || '保存失败' };
    }
    setConfig(result.config);
    if (!result.config.maps.some((m) => m.id === selectedMapId)) {
      setSelectedMapId(result.config.maps[0]?.id ?? 'arms_factory');
    }
    return { ok: true };
  };

  const handleResetConfig = async () => {
    const result = await resetConfigOnServer(settingsToken, storageMode);
    setStorageMode(result.mode);
    if (result.unauthorized) {
      setSettingsToken(null);
      return { ok: false, error: result.error || '验证已过期，请重新输入密码' };
    }
    if (!result.ok) {
      return { ok: false, error: result.error || '重置失败' };
    }
    setConfig(result.config);
    setSelectedMapId(result.config.maps[0]?.id ?? 'arms_factory');
    setPrefs({ speechEnabled: true });
    return { ok: true };
  };

  // ==================== 1. 极简首页 ====================
  if (stage === 'home') {
    return (
      <div className="relative flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <header className="flex items-center justify-end px-6 py-5">
          <button
            type="button"
            onClick={openSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            设置
          </button>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 pb-20">
          <div className="flex w-full max-w-xs flex-col items-center gap-8">
            <h1 className="font-display whitespace-nowrap text-center text-2xl font-bold tracking-wide text-[var(--text-primary)] sm:text-[26px]">
              第五人格对局辅助工具
            </h1>

            <div className="flex w-full flex-col gap-5">

              {/* 是否有 Ban 位 */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">是否有 Ban 位</span>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1">
                  <button
                    type="button"
                    aria-pressed={hasBans}
                    onClick={() => setHasBans(true)}
                    className={`rounded-lg py-2.5 text-sm font-medium transition-all ${
                      hasBans
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    有 Ban 位
                  </button>
                  <button
                    type="button"
                    aria-pressed={!hasBans}
                    onClick={() => setHasBans(false)}
                    className={`rounded-lg py-2.5 text-sm font-medium transition-all ${
                      !hasBans
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    无 Ban 位
                  </button>
                </div>
              </div>

              {/* 选择地图 */}
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="home-map-select"
                  className="text-xs font-medium text-[var(--text-muted)]"
                >
                  选择地图
                </label>
                <MapSelect
                  id="home-map-select"
                  maps={config.maps}
                  value={currentMap.id}
                  onChange={setSelectedMapId}
                />
              </div>

              {/* 开始游戏按钮 */}
              <button
                type="button"
                onClick={handleStartGame}
                className="mt-2 w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--accent-contrast)] transition-opacity hover:opacity-90"
              >
                开始游戏
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==================== 2. 设置页面 ====================
  if (stage === 'settings') {
    const canEnterEditor = Boolean(settingsToken) || Boolean(authStatus?.offlineFallback);
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setStage(returnStage)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            返回
          </button>
          <span className="text-sm font-semibold text-[var(--text-primary)]">设置</span>
          <div className="w-16" aria-hidden="true" />
        </header>

        <main className="px-4 py-6 sm:px-6 sm:py-8">
          {authLoading ? (
            <div className="flex justify-center py-20 text-xs text-[var(--text-muted)]">
              正在检查验证状态...
            </div>
          ) : canEnterEditor ? (
            <ConfigEditor
              key={config.updatedAt + '_' + storageMode}
              config={config}
              theme={theme}
              speechEnabled={prefs.speechEnabled}
              onChangeTheme={setTheme}
              onChangeSpeechEnabled={(speechEnabled) => setPrefs((p) => ({ ...p, speechEnabled }))}
              onSaveConfig={handleSaveConfig}
              onResetConfig={handleResetConfig}
            />
          ) : authStatus ? (
            <SettingsAuthGate
              authStatus={authStatus}
              onAuthenticated={(token, mode) => {
                setSettingsToken(token);
                if (mode) setStorageMode(mode);
              }}
            />
          ) : (
            <div className="flex justify-center py-20 text-xs text-[var(--text-muted)]">
              无法获取验证状态，请返回后重试。
            </div>
          )}
        </main>
      </div>
    );
  }

  // ==================== 3. 角色预测阶段（Ban 位） ====================
  if (stage === 'ban') {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setStage('home')}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            返回
          </button>

          <span className="text-sm font-semibold text-[var(--text-primary)]">{currentMap.name}</span>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.listening ? '停止语音监听' : '开启语音监听'}
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                voice.listening
                  ? 'bg-[var(--status-danger)] text-white'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {voice.listening ? (
                <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{voice.listening ? '监听中' : '语音'}</span>
            </button>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 sm:py-8">
          <BanPredictionBoard
            config={config}
            bannedHunterIds={bannedHunterIds}
            bannedSurvivorIds={bannedSurvivorIds}
            predictions={hunterPredictions}
            onToggleBanHunter={handleToggleBanHunter}
            onToggleBanSurvivor={handleToggleBanSurvivor}
            onResetBans={() => {
              setBannedHunterIds([]);
              setBannedSurvivorIds([]);
              setLockedHunterId(null);
            }}
            onProceed={handleEnterMatch}
          />
        </main>
      </div>
    );
  }

  // ==================== 4. 对局阶段（仅电机推测 + 技能记录） ====================
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* 极简顶栏 */}
      <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 px-4 py-1.5 backdrop-blur sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={() => setStage(hasBans ? 'ban' : 'home')}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{hasBans ? '预测' : '返回'}</span>
          </button>
          <span className="shrink-0 text-sm font-semibold text-[var(--text-primary)]">
            {currentMap.name}
          </span>
          {activeTimers.length > 0 ? (
            <div
              className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5"
              data-testid="active-timers-list"
            >
              {activeTimers.map((timer) => {
                const progress =
                  timer.totalSeconds > 0
                    ? Math.max(
                        0,
                        Math.min(
                          100,
                          ((timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds) * 100
                        )
                      )
                    : 100;
                const isReady = timer.remainingSeconds <= 0;
                return (
                  <div
                    key={timer.id}
                    className={`flex shrink-0 items-center gap-3 rounded-xl border px-3 py-1.5 ${
                      isReady
                        ? 'border-[var(--status-ready)]/40 bg-[var(--status-ready-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <span className="whitespace-nowrap text-sm font-semibold text-[var(--text-primary)]">
                      {timer.label}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-[var(--bg-subtle)] sm:w-28">
                        <div
                          className={`h-full transition-all duration-300 ${
                            isReady ? 'bg-[var(--status-ready)]' : 'bg-[var(--accent-warm)]'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono-num shrink-0 text-xs font-semibold ${
                          isReady
                            ? 'text-[var(--status-ready)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {isReady ? '已就绪' : formatMatchTime(timer.remainingSeconds)}
                      </span>
                      <button
                        type="button"
                        aria-label={timer.paused ? `继续 ${timer.label}` : `暂停 ${timer.label}`}
                        onClick={() => handleToggleTimerPause(timer.id)}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {timer.paused ? (
                          <Play className="h-3 w-3" />
                        ) : (
                          <Pause className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`移除 ${timer.label}`}
                        onClick={() => handleRemoveTimer(timer.id)}
                        className="text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            lockedHunter && (
              <span className="hidden truncate text-xs text-[var(--text-muted)] md:inline">
                {lockedHunter.name}
              </span>
            )
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={voice.toggle}
            aria-label={voice.listening ? '停止语音监听' : '开启语音监听'}
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              voice.listening
                ? 'bg-[var(--status-danger)] text-white'
                : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {voice.listening ? <MicOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Mic className="h-3.5 w-3.5" aria-hidden="true" />}
            <span className="hidden sm:inline">{voice.listening ? '监听中' : '语音'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] px-4 py-5 sm:px-6 sm:py-6">
        {/* 只保留两块核心区域：电机刷点推测 + 技能记录 */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CipherMapBoard
              map={currentMap}
              marks={currentMarks}
              deduction={cipherDeduction}
              onCyclePoint={cyclePointState}
              onRightClickPoint={handleRightClickPoint}
              onResetMarks={handleResetCiphers}
            />
          </div>
          <div className="lg:col-span-5">
            <CooldownPanel
              config={config}
              lockedHunter={lockedHunter}
              cooldownPhase={cooldownPhase}
              onChangeCooldownPhase={setCooldownPhase}
              onTriggerTrait={handleTriggerTrait}
              onTriggerSkill={handleTriggerSkill}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
