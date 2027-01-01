import { ArrowRight, Ban, RotateCcw } from 'lucide-react';
import type { GameConfig, HunterPrediction } from '../types/game';

interface BanPredictionBoardProps {
  config: GameConfig;
  bannedHunterIds: string[];
  bannedSurvivorIds: string[];
  predictions: HunterPrediction[];
  onToggleBanHunter: (hunterId: string) => void;
  onToggleBanSurvivor: (survivorId: string) => void;
  onResetBans: () => void;
  onProceed: () => void;
}

export function BanPredictionBoard({
  config,
  bannedHunterIds,
  bannedSurvivorIds,
  predictions,
  onToggleBanHunter,
  onToggleBanSurvivor,
  onResetBans,
  onProceed,
}: BanPredictionBoardProps) {
  const topPredictions = predictions.slice(0, 6);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {/* 标题行 */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
          角色预测
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetBans}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            清空
          </button>
          <button
            type="button"
            onClick={onProceed}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            进入对局
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Ban 位选择区 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="mb-3 text-xs font-medium text-[var(--text-primary)]">禁用求生者</div>
          <div className="flex flex-wrap gap-1.5">
            {config.survivors.map((s) => {
              const isBanned = bannedSurvivorIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={isBanned}
                  onClick={() => onToggleBanSurvivor(s.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    isBanned
                      ? 'border-[var(--status-danger)] bg-[var(--status-danger-soft)] font-medium text-[var(--status-danger)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {s.name}
                  {isBanned && <Ban className="h-3 w-3" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="mb-3 text-xs font-medium text-[var(--text-primary)]">禁用监管者</div>
          <div className="flex flex-wrap gap-1.5">
            {config.hunters.map((h) => {
              const isBanned = bannedHunterIds.includes(h.id);
              return (
                <button
                  key={h.id}
                  type="button"
                  aria-pressed={isBanned}
                  onClick={() => onToggleBanHunter(h.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    isBanned
                      ? 'border-[var(--status-danger)] bg-[var(--status-danger-soft)] font-medium text-[var(--status-danger)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {h.name}
                  {isBanned && <Ban className="h-3 w-3" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* 预测结果排行 */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3 text-xs font-medium text-[var(--text-secondary)]">
          可能出场的监管者
        </div>

        <div className="divide-y divide-[var(--border-hairline)]" data-testid="hunter-predictions-list">
          {topPredictions.map((pred, idx) => (
            <div
              key={pred.hunter.id}
              className={`px-5 py-3.5 transition-colors ${
                pred.isBanned ? 'opacity-45' : ''
              }`}
            >
              <div className="flex items-center gap-2 text-sm">
                <span className="font-mono-num w-4 text-xs text-[var(--text-muted)]">
                  {pred.isBanned ? '禁' : idx + 1}
                </span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {pred.hunter.name}
                </span>
              </div>
              {!pred.isBanned && (
                <div
                  className="mt-2 ml-6 h-1.5 w-[calc(100%-1.5rem)] overflow-hidden rounded-full bg-[var(--bg-subtle)]"
                  role="progressbar"
                  aria-label={`${pred.hunter.name}出场概率`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pred.score}
                >
                  <div
                    className="h-full rounded-full bg-[var(--accent-warm)] transition-all duration-300"
                    style={{ width: `${pred.score}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
