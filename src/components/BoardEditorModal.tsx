import { useEffect, useMemo, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import { Eraser, FlipVertical2, RotateCcw, Trash2, X } from 'lucide-react';
import { ChessPiece } from './ChessPieces';
import { buildFenFromGrid, FILES } from '../utils/chessHelpers';
import type { BoardTheme, Side } from '../types/chess';

type PalettePiece = { type: PieceSymbol; color: Side };
type EditorTool = 'erase' | PalettePiece;

interface BoardEditorModalProps {
  open: boolean;
  initialFen: string;
  theme: BoardTheme;
  onClose: () => void;
  onApplyPosition: (fen: string, orientation: Side) => void;
}

const PIECE_ORDER: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];

function fenToGrid(fen: string): (PalettePiece | null)[][] {
  try {
    const board = new Chess(fen);
    return board.board().map((row) =>
      row.map((cell) => (cell ? { type: cell.type, color: cell.color } : null))
    );
  } catch {
    return new Chess().board().map((row) =>
      row.map((cell) => (cell ? { type: cell.type, color: cell.color } : null))
    );
  }
}

function emptyGrid(): (PalettePiece | null)[][] {
  return Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => null));
}

function extractCastling(fen: string): { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean } {
  const castle = fen.split(' ')[2] ?? '';
  return {
    wK: castle.includes('K'),
    wQ: castle.includes('Q'),
    bK: castle.includes('k'),
    bQ: castle.includes('q'),
  };
}

export function BoardEditorModal({
  open,
  initialFen,
  theme,
  onClose,
  onApplyPosition,
}: BoardEditorModalProps) {
  const [grid, setGrid] = useState<(PalettePiece | null)[][]>(() => fenToGrid(initialFen));
  const [selectedTool, setSelectedTool] = useState<EditorTool>({ type: 'q', color: 'w' });
  const [turn, setTurn] = useState<Side>('w');
  const [castling, setCastling] = useState(() => extractCastling(initialFen));
  const [orientation, setOrientation] = useState<Side>('w');
  const [isPainting, setIsPainting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setGrid(fenToGrid(initialFen));
    const parts = initialFen.split(' ');
    setTurn(parts[1] === 'b' ? 'b' : 'w');
    setCastling(extractCastling(initialFen));
  }, [open, initialFen]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onUp = () => setIsPainting(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, [open, onClose]);

  const validation = useMemo(
    () => buildFenFromGrid(grid, turn, castling),
    [grid, turn, castling]
  );

  if (!open) return null;

  const applyToolToCell = (boardRow: number, boardCol: number, forceErase = false) => {
    setGrid((prev) => {
      const next = prev.map((r) => [...r]);
      if (forceErase || selectedTool === 'erase') {
        next[boardRow][boardCol] = null;
      } else {
        const existing = next[boardRow][boardCol];
        if (
          !isPainting &&
          existing &&
          existing.type === selectedTool.type &&
          existing.color === selectedTool.color
        ) {
          next[boardRow][boardCol] = null;
        } else {
          // Ensure only one king per color when placing a king
          if (selectedTool.type === 'k') {
            for (let r = 0; r < 8; r++) {
              for (let c = 0; c < 8; c++) {
                const cell = next[r][c];
                if (cell && cell.type === 'k' && cell.color === selectedTool.color) {
                  next[r][c] = null;
                }
              }
            }
          }
          next[boardRow][boardCol] = { ...selectedTool };
        }
      }
      return next;
    });
  };

  const isToolActive = (tool: EditorTool) => {
    if (tool === 'erase') return selectedTool === 'erase';
    return (
      selectedTool !== 'erase' &&
      selectedTool.type === tool.type &&
      selectedTool.color === tool.color
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[rgba(28,26,23,0.52)] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="editor-modal-title"
    >
      <div
        className="w-full max-w-[780px] max-h-[92vh] overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--color-hairline)] flex items-center justify-between gap-4">
          <div>
            <h2
              id="editor-modal-title"
              className="font-display text-xl font-semibold text-[var(--color-ink)]"
            >
              Custom Board Editor
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              Select a piece and click or drag squares to set up any position. Right-click erases.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close board editor"
            className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-[minmax(0,380px)_1fr] gap-6 items-start">
          {/* Interactive Editor Grid */}
          <div
            className="w-full max-w-[380px] mx-auto aspect-square rounded-lg overflow-hidden select-none touch-none shadow-md"
            style={{
              border: `1px solid ${theme.frameColor}`,
              backgroundColor: theme.frameColor,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
              {Array.from({ length: 64 }).map((_, index) => {
                const viewRow = Math.floor(index / 8);
                const viewCol = index % 8;
                const boardRow = orientation === 'w' ? viewRow : 7 - viewRow;
                const boardCol = orientation === 'w' ? viewCol : 7 - viewCol;
                const piece = grid[boardRow][boardCol];
                const isLight = (boardRow + boardCol) % 2 === 0;
                const bg = isLight ? theme.lightSquare : theme.darkSquare;
                const coordColor = isLight ? theme.lightCoord : theme.darkCoord;

                return (
                  <button
                    key={`${boardRow}-${boardCol}`}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setIsPainting(true);
                      applyToolToCell(boardRow, boardCol, e.button === 2);
                    }}
                    onPointerEnter={() => {
                      if (isPainting) {
                        applyToolToCell(boardRow, boardCol);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      applyToolToCell(boardRow, boardCol, true);
                    }}
                    className="relative w-full h-full p-0 border-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]"
                    style={{ backgroundColor: bg }}
                    aria-label={`${FILES[boardCol]}${8 - boardRow}`}
                  >
                    {viewCol === 0 && (
                      <span
                        className="absolute top-0.5 left-0.5 text-[9px] font-mono font-semibold leading-none pointer-events-none"
                        style={{ color: coordColor }}
                      >
                        {8 - boardRow}
                      </span>
                    )}
                    {viewRow === 7 && (
                      <span
                        className="absolute bottom-0.5 right-0.5 text-[9px] font-mono font-semibold leading-none pointer-events-none"
                        style={{ color: coordColor }}
                      >
                        {FILES[boardCol]}
                      </span>
                    )}
                    {piece && (
                      <div className="absolute inset-[5%] pointer-events-none">
                        <ChessPiece type={piece.type} color={piece.color} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Palette & Position Controls */}
          <div className="space-y-5">
            {/* White pieces */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--color-ink-muted)]">White pieces</div>
              <div className="grid grid-cols-6 gap-1.5">
                {PIECE_ORDER.map((type) => {
                  const active = isToolActive({ type, color: 'w' });
                  return (
                    <button
                      key={`w-${type}`}
                      type="button"
                      onClick={() => setSelectedTool({ type, color: 'w' })}
                      className={`aspect-square rounded-md border p-1 transition-colors ${
                        active
                          ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)] ring-1 ring-[var(--color-accent)]'
                          : 'bg-[var(--color-canvas)] border-[var(--color-hairline)] hover:bg-[var(--color-surface-muted)]'
                      }`}
                      aria-label={`White ${type}`}
                    >
                      <ChessPiece type={type} color="w" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Black pieces */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--color-ink-muted)]">Black pieces</div>
              <div className="grid grid-cols-6 gap-1.5">
                {PIECE_ORDER.map((type) => {
                  const active = isToolActive({ type, color: 'b' });
                  return (
                    <button
                      key={`b-${type}`}
                      type="button"
                      onClick={() => setSelectedTool({ type, color: 'b' })}
                      className={`aspect-square rounded-md border p-1 transition-colors ${
                        active
                          ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)] ring-1 ring-[var(--color-accent)]'
                          : 'bg-[var(--color-canvas)] border-[var(--color-hairline)] hover:bg-[var(--color-surface-muted)]'
                      }`}
                      aria-label={`Black ${type}`}
                    >
                      <ChessPiece type={type} color="b" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Erase & Board Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTool('erase')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  isToolActive('erase')
                    ? 'bg-[rgba(185,28,28,0.1)] border-[var(--color-danger)] text-[var(--color-danger)]'
                    : 'bg-[var(--color-canvas)] border-[var(--color-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Erase</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const start = new Chess().fen();
                  setGrid(fenToGrid(start));
                  setCastling({ wK: true, wQ: true, bK: true, bQ: true });
                  setTurn('w');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Starting Position</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGrid(emptyGrid());
                  setCastling({ wK: false, wQ: false, bK: false, bQ: false });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] transition-colors"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
            </div>

            {/* Side to Move */}
            <div className="pt-2 border-t border-[var(--color-hairline)] flex items-center justify-between gap-4">
              <span className="text-xs font-semibold text-[var(--color-ink-muted)]">
                Side to move
              </span>
              <div className="inline-flex items-center p-1 bg-[var(--color-surface-muted)] rounded-md gap-0.5">
                {(['w', 'b'] as Side[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setTurn(s)}
                    className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                      turn === s
                        ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {s === 'w' ? 'White' : 'Black'}
                  </button>
                ))}
              </div>
            </div>

            {/* Castling Rights */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--color-ink-muted)]">
                Castling rights
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[var(--color-ink)]">
                {(
                  [
                    ['wK', 'White kingside (O-O)'],
                    ['wQ', 'White queenside (O-O-O)'],
                    ['bK', 'Black kingside (O-O)'],
                    ['bQ', 'Black queenside (O-O-O)'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={castling[key]}
                      onChange={(e) =>
                        setCastling((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="rounded border-[var(--color-hairline)] accent-[var(--color-accent)]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Validation feedback */}
            {validation.error ? (
              <p className="text-xs font-medium text-[var(--color-danger)]">{validation.error}</p>
            ) : (
              <p className="text-xs font-mono text-[var(--color-ink-subtle)] break-all">
                {validation.fen}
              </p>
            )}
          </div>
        </div>

        <div className="px-6 py-4 bg-[var(--color-canvas)] border-t border-[var(--color-hairline)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!validation.fen}
            onClick={() => {
              if (validation.fen) {
                onApplyPosition(validation.fen, orientation);
                onClose();
              }
            }}
            className="px-5 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            Analyze Position
          </button>
        </div>
      </div>
    </div>
  );
}
