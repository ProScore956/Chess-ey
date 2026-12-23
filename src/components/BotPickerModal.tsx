import { useEffect, useState } from 'react';
import { Shuffle, X } from 'lucide-react';
import { CHESS_BOTS, type ChessBot } from '../data/bots';
import { ChessPiece } from './ChessPieces';
import type { Side } from '../types/chess';

type SideChoice = 'w' | 'b' | 'random';

interface BotPickerModalProps {
  open: boolean;
  initialBotId?: string | null;
  onClose: () => void;
  onStartVsBot: (bot: ChessBot, playerSide: Side, showHints: boolean) => void;
}

export function BotPickerModal({
  open,
  initialBotId,
  onClose,
  onStartVsBot,
}: BotPickerModalProps) {
  const [selectedBotId, setSelectedBotId] = useState<string>(initialBotId || 'elena');
  const [sideChoice, setSideChoice] = useState<SideChoice>('w');
  const [showHints, setShowHints] = useState<boolean>(true);

  useEffect(() => {
    if (open && initialBotId) {
      setSelectedBotId(initialBotId);
    }
  }, [open, initialBotId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedBot = CHESS_BOTS.find((b) => b.id === selectedBotId) ?? CHESS_BOTS[1];

  const handleLaunch = () => {
    const resolvedSide: Side =
      sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;
    onStartVsBot(selectedBot, resolvedSide, showHints);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[rgba(28,26,23,0.54)] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bot-picker-title"
    >
      <div
        className="w-full max-w-[780px] max-h-[90vh] flex flex-col bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--color-hairline)] flex items-center justify-between gap-4">
          <div>
            <h2
              id="bot-picker-title"
              className="font-display text-xl font-semibold text-[var(--color-ink)]"
            >
              Play a Bot
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              Choose an opponent from 400 to 2650 Elo, each with their own playing style and commentary.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bot picker"
            className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bot roster grid */}
        <div className="flex-1 overflow-y-auto history-scroll p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CHESS_BOTS.map((bot) => {
              const active = bot.id === selectedBot.id;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => setSelectedBotId(bot.id)}
                  className={`flex flex-col text-left rounded-lg overflow-hidden border transition-all duration-150 ${
                    active
                      ? 'border-[var(--color-accent)] ring-1 ring-[var(--color-accent)] bg-[var(--color-surface)] shadow-sm'
                      : 'border-[var(--color-hairline)] bg-[var(--color-canvas)] hover:border-[rgba(28,26,23,0.3)]'
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--color-surface-muted)]">
                    <img
                      src={bot.avatar}
                      alt={`${bot.name}, ${bot.elo} Elo chess bot`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-[var(--color-ink)] truncate">
                        {bot.name}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[var(--color-accent)] tabular-nums shrink-0">
                        {bot.elo}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--color-ink-subtle)]">
                      {bot.levelLabel} · {bot.styleTag}
                    </div>
                    <p className="text-xs text-[var(--color-ink-muted)] leading-snug pt-0.5 line-clamp-2">
                      {bot.bio}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom launch controls */}
        <div className="px-6 py-4 bg-[var(--color-canvas)] border-t border-[var(--color-hairline)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Play as selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[var(--color-ink-muted)]">Play as</span>
              <div className="inline-flex items-center p-1 bg-[var(--color-surface-muted)] rounded-md gap-0.5">
                <button
                  type="button"
                  onClick={() => setSideChoice('w')}
                  aria-label="Play as White"
                  className={`w-8 h-7 rounded flex items-center justify-center transition-colors ${
                    sideChoice === 'w'
                      ? 'bg-[var(--color-surface)] shadow-xs'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <div className="w-5 h-5">
                    <ChessPiece type="k" color="w" />
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setSideChoice('random')}
                  aria-label="Random side"
                  title="Random side"
                  className={`w-8 h-7 rounded flex items-center justify-center text-[var(--color-ink)] transition-colors ${
                    sideChoice === 'random'
                      ? 'bg-[var(--color-surface)] shadow-xs'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSideChoice('b')}
                  aria-label="Play as Black"
                  className={`w-8 h-7 rounded flex items-center justify-center transition-colors ${
                    sideChoice === 'b'
                      ? 'bg-[var(--color-surface)] shadow-xs'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <div className="w-5 h-5">
                    <ChessPiece type="k" color="b" />
                  </div>
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--color-ink)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showHints}
                onChange={(e) => setShowHints(e.target.checked)}
                className="rounded border-[var(--color-hairline)] accent-[var(--color-accent)]"
              />
              <span>Show best-move arrow</span>
            </label>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleLaunch}
              className="px-5 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap"
            >
              Play {selectedBot.name} ({selectedBot.elo})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
