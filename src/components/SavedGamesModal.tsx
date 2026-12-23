import { useEffect, useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import type { SavedGame } from '../types/chess';
import { MoveTierBadge } from './MoveTierBadge';

interface SavedGamesModalProps {
  open: boolean;
  games: SavedGame[];
  activeGameId: string | null;
  onClose: () => void;
  onOpenGame: (game: SavedGame) => void;
  onRenameGame: (id: string, title: string) => void;
  onDeleteGame: (id: string) => void;
}

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function SavedGamesModal({
  open,
  games,
  activeGameId,
  onClose,
  onOpenGame,
  onRenameGame,
  onDeleteGame,
}: SavedGamesModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingId) setEditingId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, editingId, onClose]);

  if (!open) return null;

  const commitRename = (id: string) => {
    if (draftTitle.trim()) {
      onRenameGame(id, draftTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[rgba(28,26,23,0.5)] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-modal-title"
    >
      <div
        className="w-full max-w-[600px] max-h-[85vh] flex flex-col bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--color-hairline)] flex items-center justify-between gap-4">
          <div>
            <h2
              id="saved-modal-title"
              className="font-display text-xl font-semibold text-[var(--color-ink)]"
            >
              Saved Games
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              Stored locally in your browser so you can revisit any review later.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved games"
            className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto history-scroll divide-y divide-[var(--color-hairline)]">
          {games.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2">
              <p className="font-display text-lg font-medium text-[var(--color-ink)]">
                No saved games yet
              </p>
              <p className="text-sm text-[var(--color-ink-muted)] max-w-[38ch] mx-auto">
                Play a game or import a PGN, run Game Review, and click Save Game to keep it here.
              </p>
            </div>
          ) : (
            games.map((game) => {
              const movesCount = Math.max(0, game.history.length - 1);
              const classes = Object.values(game.classifications);
              const brilliants = classes.filter((c) => c.tier === 'brilliant').length;
              const blunders = classes.filter((c) => c.tier === 'blunder').length;
              const isEditing = editingId === game.id;
              const isActive = activeGameId === game.id;

              return (
                <div
                  key={game.id}
                  className={`px-6 py-4 flex items-center justify-between gap-4 ${
                    isActive ? 'bg-[var(--color-accent-soft)]' : 'hover:bg-[var(--color-canvas)]'
                  } transition-colors`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(game.id);
                          }}
                          autoFocus
                          className="flex-1 min-w-0 px-2.5 py-1 text-sm bg-[var(--color-surface)] border border-[var(--color-accent)] rounded-md text-[var(--color-ink)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(game.id)}
                          aria-label="Confirm rename"
                          className="p-1.5 text-[var(--color-accent)] hover:bg-[var(--color-surface-muted)] rounded"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenGame(game);
                          onClose();
                        }}
                        className="text-left block w-full group"
                      >
                        <div className="font-medium text-sm text-[var(--color-ink)] group-hover:text-[var(--color-accent)] truncate transition-colors">
                          {game.title}
                        </div>
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--color-ink-muted)] tabular-nums">
                      <span>{formatDate(game.updatedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {movesCount} {movesCount === 1 ? 'ply' : 'plies'}
                      </span>
                      {(game.whiteAccuracy !== null || game.blackAccuracy !== null) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            W {game.whiteAccuracy !== null ? `${game.whiteAccuracy.toFixed(1)}%` : '—'}
                            {' / '}
                            B {game.blackAccuracy !== null ? `${game.blackAccuracy.toFixed(1)}%` : '—'}
                          </span>
                        </>
                      )}
                      {brilliants > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <MoveTierBadge tier="brilliant" size="xs" />
                          <span>{brilliants}</span>
                        </span>
                      )}
                      {blunders > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <MoveTierBadge tier="blunder" size="xs" />
                          <span>{blunders}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenGame(game);
                        onClose();
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(game.id);
                        setDraftTitle(game.title);
                      }}
                      title="Rename game"
                      aria-label="Rename game"
                      className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGame(game.id)}
                      title="Delete game"
                      aria-label="Delete game"
                      className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-danger)] rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
