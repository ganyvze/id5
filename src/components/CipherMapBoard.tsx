import { RotateCcw } from 'lucide-react';
import type { CipherDeductionResult, CipherMarkState, MapConfig } from '../types/game';

interface CipherMapBoardProps {
  map: MapConfig;
  marks: Record<string, CipherMarkState>;
  deduction: CipherDeductionResult;
  onCyclePoint: (pointId: string) => void;
  onRightClickPoint: (pointId: string) => void;
  onResetMarks: () => void;
}

const STATE_LABEL: Record<CipherMarkState, string> = {
  unknown: '未确认',
  present: '有电机',
  absent: '没电机',
  decoded: '已修完',
  legacy: '遗产',
};

export function CipherMapBoard({
  map,
  marks,
  deduction,
  onCyclePoint,
  onRightClickPoint,
  onResetMarks,
}: CipherMapBoardProps) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
      {/* 标题与重置 */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">电机刷点推测</h2>

        <button
          type="button"
          onClick={onResetMarks}
          aria-label="重置电机标记"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-transparent px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          重置
        </button>
      </div>

      {/* 极简 SVG 平面图 */}
      <div
        className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--map-bg)]"
        data-testid="cipher-map-surface"
      >
        <svg
          viewBox="0 0 1000 620"
          className="block h-auto w-full select-none"
          role="img"
          aria-label={`${map.name}电机刷点图`}
        >
          <rect
            x="28"
            y="28"
            width="944"
            height="564"
            rx="14"
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />

          {map.buildings.map((b, idx) => {
            const isWater = b.kind === 'water';
            const isRoad = b.kind === 'road';
            const isBuilding = b.kind === 'building';
            const fill = isWater
              ? 'rgba(56, 118, 168, 0.14)'
              : isRoad
              ? 'var(--map-road)'
              : isBuilding
              ? 'var(--map-building)'
              : 'var(--bg-subtle)';
            const stroke = isWater
              ? 'rgba(56, 118, 168, 0.35)'
              : 'var(--map-wall)';
            return (
              <g key={`${b.label ?? 'b'}-${idx}`}>
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx={8}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isBuilding ? 1.5 : 1}
                />
                {b.label && (
                  <text
                    x={b.x + b.w / 2}
                    y={b.y + 22}
                    textAnchor="middle"
                    fill="var(--map-label)"
                    fontSize="13"
                    fontWeight="500"
                  >
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}

          {map.gates.map((gate) => (
            <g key={gate.label}>
              <rect
                x={gate.x - 28}
                y={gate.y - 11}
                width="56"
                height="22"
                rx="4"
                fill="var(--bg-surface)"
                stroke="var(--border-strong)"
                strokeWidth="1.2"
              />
              <text
                x={gate.x}
                y={gate.y + 4}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="11"
                fontWeight="500"
              >
                {gate.label}
              </text>
            </g>
          ))}

          {map.cipherPoints.map((pt) => {
            const state = marks[pt.id] ?? 'unknown';
            const prob = deduction.pointProbabilities[pt.id] ?? 0;
            const isRecommended = deduction.recommendedNextPoint?.id === pt.id;
            const isLockedSpawn = deduction.status === 'locked' && prob === 100 && state === 'unknown';
            const isEliminated = state === 'unknown' && deduction.matchingPresets.length > 0 && prob === 0;

            let circleFill = 'var(--bg-surface)';
            let circleStroke = 'var(--border-strong)';
            let textColor = 'var(--text-primary)';

            if (state === 'present') {
              circleFill = 'var(--status-ready)';
              circleStroke = 'var(--status-ready)';
              textColor = '#FFFFFF';
            } else if (state === 'legacy') {
              circleFill = 'var(--status-legacy)';
              circleStroke = 'var(--status-legacy)';
              textColor = '#FFFFFF';
            } else if (state === 'decoded') {
              circleFill = 'var(--accent-warm)';
              circleStroke = 'var(--accent-warm)';
              textColor = '#FFFFFF';
            } else if (state === 'absent') {
              circleFill = 'var(--status-danger-soft)';
              circleStroke = 'var(--status-danger)';
              textColor = 'var(--status-danger)';
            } else if (isLockedSpawn) {
              circleFill = 'var(--status-ready-soft)';
              circleStroke = 'var(--status-ready)';
              textColor = 'var(--status-ready)';
            } else if (isEliminated) {
              circleFill = 'var(--bg-subtle)';
              circleStroke = 'var(--border-hairline)';
              textColor = 'var(--text-muted)';
            } else if (isRecommended) {
              circleStroke = 'var(--accent-warm)';
              textColor = 'var(--accent-warm)';
            }

            return (
              <g
                key={pt.id}
                role="button"
                tabIndex={0}
                aria-label={`${pt.number}号 ${pt.name}，状态：${STATE_LABEL[state]}`}
                onClick={() => onCyclePoint(pt.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onRightClickPoint(pt.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onCyclePoint(pt.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
                opacity={isEliminated ? 0.45 : 1}
              >
                {(isRecommended || isLockedSpawn) && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="26"
                    fill="none"
                    stroke={isLockedSpawn ? 'var(--status-ready)' : 'var(--accent-warm)'}
                    strokeWidth="2"
                    strokeDasharray={isLockedSpawn ? undefined : '4 3'}
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="19"
                  fill={circleFill}
                  stroke={circleStroke}
                  strokeWidth="2"
                />
                <text
                  x={pt.x}
                  y={pt.y + 5}
                  textAnchor="middle"
                  fill={textColor}
                  fontSize="14"
                  fontWeight="700"
                  className="font-mono-num"
                >
                  {pt.number}
                </text>
                <rect
                  x={pt.x - 40}
                  y={pt.y + 23}
                  width="80"
                  height="19"
                  rx="4"
                  fill="var(--bg-surface)"
                  fillOpacity="0.94"
                  stroke="var(--border-hairline)"
                  strokeWidth="0.8"
                />
                <text
                  x={pt.x}
                  y={pt.y + 36}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="11"
                  fontWeight="500"
                >
                  {pt.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 极简图例 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--status-ready)]" aria-hidden="true" />
          有电机
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full border-2 border-[var(--status-ready)]" aria-hidden="true" />
          推测刷出
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full border border-[var(--status-danger)] bg-[var(--status-danger-soft)]" aria-hidden="true" />
          没电机
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--accent-warm)]" aria-hidden="true" />
          已修完
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--status-legacy)]" aria-hidden="true" />
          遗产
        </span>
      </div>
    </section>
  );
}
