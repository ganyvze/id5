import type { GameConfig, HunterConfig } from '../types/game';

interface CooldownPanelProps {
  config: GameConfig;
  lockedHunter: HunterConfig | null;
  cooldownPhase: 'initial' | 'regular';
  onChangeCooldownPhase: (phase: 'initial' | 'regular') => void;
  onTriggerTrait: (traitId: string, forcePhase?: 'initial' | 'regular') => void;
  onTriggerSkill: (
    ownerName: string,
    skillId: string,
    skillName: string,
    cooldown: number,
    initialCooldown: number,
    alertBefore: number,
    forcePhase?: 'initial' | 'regular'
  ) => void;
}

export function CooldownPanel({
  config,
  lockedHunter,
  cooldownPhase,
  onChangeCooldownPhase,
  onTriggerTrait,
  onTriggerSkill,
}: CooldownPanelProps) {
  const getDisplayCd = (regular: number, initial?: number) => {
    if (cooldownPhase === 'initial' && typeof initial === 'number' && initial > 0) {
      return { seconds: initial, isInitial: true, differs: initial !== regular };
    }
    return {
      seconds: regular,
      isInitial: false,
      differs: typeof initial === 'number' && initial > 0 && initial !== regular,
    };
  };

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
      {/* 标题行 + 开局 / 常规 切换 */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">技能记录</h2>

        <div className="flex items-center gap-0.5 rounded-lg bg-[var(--bg-subtle)] p-0.5">
          <button
            type="button"
            aria-pressed={cooldownPhase === 'initial'}
            onClick={() => onChangeCooldownPhase('initial')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              cooldownPhase === 'initial'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            开局冷却
          </button>
          <button
            type="button"
            aria-pressed={cooldownPhase === 'regular'}
            onClick={() => onChangeCooldownPhase('regular')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              cooldownPhase === 'regular'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            常规冷却
          </button>
        </div>
      </div>

      {/* 统一风格的辅助特质按钮网格（闪现与其他特质一致） */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {config.traits.map((trait) => {
          const cd = getDisplayCd(trait.cooldown, trait.initialCooldown);
          return (
            <button
              key={trait.id}
              type="button"
              onClick={() => onTriggerTrait(trait.id)}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {trait.name}
                </div>
                {cd.differs && (
                  <div className="truncate text-[10px] text-[var(--text-muted)]">
                    {cd.isInitial ? `常规 ${trait.cooldown}s` : `开局 ${trait.initialCooldown}s`}
                  </div>
                )}
              </div>
              <span
                className={`font-mono-num shrink-0 text-xs font-medium ${
                  cd.isInitial ? 'text-[var(--accent-warm)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {cd.seconds}s
              </span>
            </button>
          );
        })}
      </div>

      {/* 锁定监管专属技能 */}
      {lockedHunter && (
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <div className="mb-2 text-xs font-medium text-[var(--text-muted)]">
            {lockedHunter.name} 技能
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {lockedHunter.skills.map((skill) => {
              const cd = getDisplayCd(skill.cooldown, skill.initialCooldown);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() =>
                    onTriggerSkill(
                      lockedHunter.name,
                      skill.id,
                      skill.name,
                      skill.cooldown,
                      skill.initialCooldown ?? 0,
                      config.defaultAlertBeforeSeconds
                    )
                  }
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {skill.name}
                    </div>
                    {cd.differs && (
                      <div className="truncate text-[10px] text-[var(--text-muted)]">
                        {cd.isInitial ? `开局 · 常规 ${skill.cooldown}s` : `常规 · 开局 ${skill.initialCooldown}s`}
                      </div>
                    )}
                  </div>
                  <span className="font-mono-num shrink-0 text-xs font-medium text-[var(--accent-warm)]">
                    {cd.seconds}s
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
