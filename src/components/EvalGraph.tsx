import { useState } from 'react';
import {
  MOVE_TIER_META,
  type HistoryEntry,
  type MoveClassification,
} from '../types/chess';
import { formatScore, getEvalBarWhitePercent } from '../utils/chessHelpers';

interface EvalGraphProps {
  history: HistoryEntry[];
  classifications: Record<number, MoveClassification>;
  currentIndex: number;
  onJumpToHistory: (index: number) => void;
}

export function EvalGraph({
  history,
  classifications,
  currentIndex,
  onJumpToHistory,
}: EvalGraphProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const count = history.length;
  if (count <= 1) {
    return (
      <div className="h-[92px] rounded-md bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-center justify-center text-xs text-[var(--color-ink-subtle)]">
        Play a move to view the advantage graph.
      </div>
    );
  }

  const width = 360;
  const height = 92;
  const padX = 4;
  const padY = 6;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points: { idx: number; x: number; y: number; pct: number; cls?: MoveClassification }[] = [];

  for (let i = 0; i < count; i++) {
    const cls = classifications[i];
    const pct =
      i === 0
        ? 53
        : cls
          ? getEvalBarWhitePercent(cls.evalAfter, null)
          : i > 0 && points[i - 1]
            ? points[i - 1].pct
            : 50;
    const x = padX + (count === 1 ? 0 : (i / (count - 1)) * plotW);
    const y = padY + (1 - pct / 100) * plotH;
    points.push({ idx: i, x, y, pct, cls });
  }

  const midY = padY + plotH / 2;
  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${midY.toFixed(1)} L ${points[0].x.toFixed(1)} ${midY.toFixed(1)} Z`;

  const currentPoint = points[Math.min(currentIndex, points.length - 1)];
  const activeHover = hoveredIdx !== null ? points[hoveredIdx] : null;
  const highlightedTiers = new Set(['brilliant', 'great', 'blunder', 'miss', 'mistake']);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)] h-4">
        <span>Advantage graph</span>
        {activeHover && activeHover.idx > 0 ? (
          <span className="font-mono tabular-nums text-[var(--color-ink)]">
            {Math.ceil(activeHover.idx / 2)}.{activeHover.idx % 2 === 0 ? '..' : ''}{' '}
            {history[activeHover.idx]?.san}{' '}
            {activeHover.cls ? `· ${formatScore(activeHover.cls.evalAfter)}` : ''}
          </span>
        ) : (
          <span className="text-[var(--color-ink-subtle)]">Click to jump</span>
        )}
      </div>

      <div className="relative rounded-md overflow-hidden border border-[var(--color-hairline)] bg-[#23201C]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[92px] block"
          onMouseLeave={() => setHoveredIdx(null)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            const idx = Math.round(relX * (count - 1));
            onJumpToHistory(Math.max(0, Math.min(count - 1, idx)));
          }}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            const idx = Math.round(relX * (count - 1));
            setHoveredIdx(Math.max(0, Math.min(count - 1, idx)));
          }}
          role="img"
          aria-label="Evaluation graph across moves"
        >
          {/* White advantage region */}
          <path d={areaPath} fill="#F5F2EC" fillOpacity={0.92} />

          {/* Crisp neutral midline */}
          <line
            x1={padX}
            y1={midY}
            x2={width - padX}
            y2={midY}
            stroke="rgba(160, 152, 140, 0.55)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Main curve stroke */}
          <path
            d={linePath}
            fill="none"
            stroke="#0F6B50"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />

          {/* Current move cursor */}
          {currentPoint && (
            <line
              x1={currentPoint.x}
              y1={0}
              x2={currentPoint.x}
              y2={height}
              stroke="#0F6B50"
              strokeWidth="1.4"
              opacity={0.75}
            />
          )}

          {/* Key move tier markers */}
          {points.map((p) => {
            if (!p.cls || !highlightedTiers.has(p.cls.tier)) return null;
            const meta = MOVE_TIER_META[p.cls.tier];
            return (
              <circle
                key={p.idx}
                cx={p.x}
                cy={p.y}
                r={p.idx === currentIndex ? 4.8 : 3.4}
                fill={meta.color}
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
