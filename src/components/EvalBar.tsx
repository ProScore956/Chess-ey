import { formatScore, getEvalBarWhitePercent } from '../utils/chessHelpers';
import type { GameOutcome, ScoreValue, Side } from '../types/chess';

interface EvalBarProps {
  score: ScoreValue | null;
  outcome: GameOutcome | null;
  orientation: Side;
}

export function EvalBar({ score, outcome, orientation }: EvalBarProps) {
  const whitePercent = getEvalBarWhitePercent(score, outcome);
  const labelText = outcome
    ? outcome.type === 'checkmate'
      ? outcome.winner === 'w'
        ? '1-0'
        : '0-1'
      : '½-½'
    : score
      ? formatScore(score)
      : '0.0';

  const whiteAhead = outcome
    ? outcome.winner === 'w'
    : score
      ? score.type === 'mate'
        ? score.value > 0
        : score.value >= 0
      : true;

  // When oriented with White at bottom, White's bar sits at the bottom.
  // When flipped (Black at bottom), White's bar sits at the top.
  const whiteIsOnBottom = orientation === 'w';

  return (
    <div
      className="relative w-7 sm:w-8 self-stretch rounded-md overflow-hidden border border-[var(--color-hairline)] bg-[#23201C] select-none shrink-0"
      aria-label={`Position evaluation: ${labelText}`}
      title={`Evaluation: ${labelText}`}
    >
      {/* White advantage fill animated via scaleY compositor transform */}
      <div
        className="absolute inset-x-0 w-full h-full bg-[#F7F4ED] transition-transform duration-300 ease-out"
        style={{
          transformOrigin: whiteIsOnBottom ? 'bottom' : 'top',
          transform: `scaleY(${whitePercent / 100})`,
        }}
      />

      {/* Midpoint hairline */}
      <div
        className="absolute inset-x-0 top-1/2 h-px bg-[rgba(128,120,110,0.45)] pointer-events-none"
        aria-hidden="true"
      />

      {/* Crisp numeric label positioned inside the leading side's half */}
      <div
        className={`absolute inset-x-0 flex justify-center px-0.5 text-[10px] font-mono font-semibold tabular-nums leading-none pointer-events-none ${
          whiteAhead
            ? whiteIsOnBottom
              ? 'bottom-2 text-[#1C1A17]'
              : 'top-2 text-[#1C1A17]'
            : whiteIsOnBottom
              ? 'top-2 text-[#F7F4ED]'
              : 'bottom-2 text-[#F7F4ED]'
        }`}
      >
        {labelText}
      </div>
    </div>
  );
}
