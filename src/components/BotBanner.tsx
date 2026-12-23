import type { ChessBot } from '../data/bots';

interface BotBannerProps {
  bot: ChessBot;
  message: string;
  isThinking: boolean;
  onSwitchBot: () => void;
  onExitBotMode: () => void;
}

export function BotBanner({
  bot,
  message,
  isThinking,
  onSwitchBot,
  onExitBotMode,
}: BotBannerProps) {
  return (
    <div className="mb-2 pl-10 sm:pl-11">
      <div className="flex items-start gap-3 p-3 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg shadow-[0_3px_14px_rgba(28,26,23,0.05)]">
        <div className="w-12 h-12 rounded-md overflow-hidden border border-[var(--color-hairline)] shrink-0 bg-[var(--color-surface-muted)]">
          <img
            src={bot.avatar}
            alt={`${bot.name}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-display text-base font-semibold text-[var(--color-ink)] truncate">
                {bot.name}
              </span>
              <span className="font-mono text-xs font-semibold text-[var(--color-accent)] tabular-nums shrink-0">
                {bot.elo}
              </span>
              <span className="text-xs text-[var(--color-ink-subtle)] hidden sm:inline whitespace-nowrap">
                · {bot.levelLabel}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-[var(--color-ink-muted)] shrink-0">
              <button
                type="button"
                onClick={onSwitchBot}
                className="hover:text-[var(--color-ink)] transition-colors whitespace-nowrap"
              >
                Switch Bot
              </button>
              <button
                type="button"
                onClick={onExitBotMode}
                className="hover:text-[var(--color-ink)] transition-colors whitespace-nowrap"
              >
                Free Board
              </button>
            </div>
          </div>

          <p className="text-sm text-[var(--color-ink-muted)] leading-snug">
            {isThinking ? (
              <span className="italic text-[var(--color-ink-subtle)]">
                {bot.name} is thinking...
              </span>
            ) : (
              message
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
