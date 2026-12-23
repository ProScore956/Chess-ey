import type { AppMode } from '../types/chess';

interface HeaderProps {
  mode: AppMode;
  savedCount: number;
  onGoHome: () => void;
  onOpenBots: () => void;
  onOpenImport: () => void;
  onOpenEditor: () => void;
  onOpenSaved: () => void;
  onNewGame: () => void;
}

export function Header({
  mode,
  savedCount,
  onGoHome,
  onOpenBots,
  onOpenImport,
  onOpenEditor,
  onOpenSaved,
  onNewGame,
}: HeaderProps) {
  return (
    <header className="w-full border-b border-[var(--color-hairline)] bg-[var(--color-canvas)]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={onGoHome}
          className="font-display text-xl font-semibold tracking-tight text-[var(--color-ink)] whitespace-nowrap shrink-0 hover:text-[var(--color-accent)] transition-colors"
        >
          Best Move Chess
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--color-ink-muted)]">
          <button
            type="button"
            onClick={onOpenBots}
            className="hover:text-[var(--color-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            Play Bot
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="hover:text-[var(--color-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            Import
          </button>
          <button
            type="button"
            onClick={onOpenEditor}
            className="hover:text-[var(--color-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            Board Editor
          </button>
          <button
            type="button"
            onClick={onOpenSaved}
            className="hover:text-[var(--color-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            {savedCount > 0 ? `Saved (${savedCount})` : 'Saved'}
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewGame}
            className="px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {mode === 'ANALYZING' ? 'New Game' : 'Open Board'}
          </button>
        </div>
      </div>
    </header>
  );
}
