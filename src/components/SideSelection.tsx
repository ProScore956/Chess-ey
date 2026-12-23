import { useMemo } from 'react';
import { Chess } from 'chess.js';
import { ArrowRight, Users } from 'lucide-react';
import { ChessPiece } from './ChessPieces';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { BOARD_THEMES, type Side } from '../types/chess';

interface SideSelectionProps {
  selectedSide: Side;
  onSelectSide: (side: Side) => void;
  onStart: (side: Side) => void;
  onOpenBots: () => void;
}

export function SideSelection({
  selectedSide,
  onSelectSide,
  onStart,
  onOpenBots,
}: SideSelectionProps) {
  const previewChess = useMemo(() => {
    const c = new Chess();
    if (selectedSide === 'b') {
      c.move('e4');
    }
    return c;
  }, [selectedSide]);

  const previewArrows: BoardArrow[] =
    selectedSide === 'w'
      ? [{ from: 'e2', to: 'e4', kind: 'best' }]
      : [{ from: 'c7', to: 'c5', kind: 'best' }];

  const previewLastMove =
    selectedSide === 'b' ? { from: 'e2' as const, to: 'e4' as const } : null;

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
        {/* Left: Editorial headline & side choice */}
        <div className="lg:col-span-6 space-y-8">
          <div className="space-y-4">
            <p className="text-sm font-medium text-[var(--color-accent)]">
              Powered by Stockfish 19
            </p>
            <h1
              className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--color-ink)] leading-[1.1]"
              style={{ textWrap: 'balance' }}
            >
              Move every piece. See the best reply.
            </h1>
            <p className="text-base sm:text-lg text-[var(--color-ink-muted)] leading-relaxed max-w-[52ch]">
              Analyze freely by moving both sides, import PGN games, or challenge bots from 400 to
              2650 Elo with live commentary and full-game review.
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-[var(--color-ink)]">Choose your side</p>
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => onSelectSide('w')}
                className={`group flex flex-col items-start gap-4 p-5 rounded-lg border text-left transition-all duration-150 ${
                  selectedSide === 'w'
                    ? 'bg-[var(--color-surface)] border-[var(--color-accent)] ring-1 ring-[var(--color-accent)] shadow-sm'
                    : 'bg-[var(--color-surface)] border-[var(--color-hairline)] hover:border-[rgba(28,26,23,0.28)]'
                }`}
              >
                <div className="w-12 h-12">
                  <ChessPiece type="k" color="w" />
                </div>
                <div className="space-y-1">
                  <div className="font-display text-xl font-semibold text-[var(--color-ink)]">
                    White
                  </div>
                  <div className="text-sm text-[var(--color-ink-muted)]">
                    Moves first · Bottom view
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectSide('b')}
                className={`group flex flex-col items-start gap-4 p-5 rounded-lg border text-left transition-all duration-150 ${
                  selectedSide === 'b'
                    ? 'bg-[var(--color-surface)] border-[var(--color-accent)] ring-1 ring-[var(--color-accent)] shadow-sm'
                    : 'bg-[var(--color-surface)] border-[var(--color-hairline)] hover:border-[rgba(28,26,23,0.28)]'
                }`}
              >
                <div className="w-12 h-12">
                  <ChessPiece type="k" color="b" />
                </div>
                <div className="space-y-1">
                  <div className="font-display text-xl font-semibold text-[var(--color-ink)]">
                    Black
                  </div>
                  <div className="text-sm text-[var(--color-ink-muted)]">
                    Replies second · Flipped view
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onStart(selectedSide)}
              className="inline-flex items-center gap-2.5 px-6 py-3 text-base font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <span>Start as {selectedSide === 'w' ? 'White' : 'Black'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenBots}
              className="inline-flex items-center gap-2 px-5 py-3 text-base font-medium text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:bg-[var(--color-surface-muted)] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Users className="w-4 h-4" />
              <span>Play a Bot</span>
            </button>
          </div>
        </div>

        {/* Right: Live oriented preview board */}
        <div className="lg:col-span-6 flex flex-col items-center">
          <div className="w-full max-w-[460px]">
            <ChessBoard
              chess={previewChess}
              orientation={selectedSide}
              theme={BOARD_THEMES.walnut}
              lastMove={previewLastMove}
              arrows={previewArrows}
              pendingPromotion={null}
              onAttemptMove={() => {}}
              onConfirmPromotion={() => {}}
              onCancelPromotion={() => {}}
              disabled
            />
            <div className="mt-3 flex items-center justify-between text-xs text-[var(--color-ink-subtle)] px-1">
              <span>
                {selectedSide === 'w'
                  ? 'Preview · White opening e4'
                  : 'Preview · Reply to e4 with c5'}
              </span>
              <span className="font-mono tabular-nums">Stockfish 19</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
