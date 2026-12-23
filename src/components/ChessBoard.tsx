import { useMemo, useRef, useState } from 'react';
import type { Chess, PieceSymbol, Square } from 'chess.js';
import { ChessPiece } from './ChessPieces';
import { MoveTierBadge } from './MoveTierBadge';
import {
  coordsToSquare,
  isLightSquare,
  squareToCoords,
} from '../utils/chessHelpers';
import type { BoardTheme, MoveTier, PendingPromotion, Side } from '../types/chess';

export interface BoardArrow {
  from: Square;
  to: Square;
  kind: 'best' | 'secondary' | 'preview' | 'threat';
}

interface ChessBoardProps {
  chess: Chess;
  orientation: Side;
  theme: BoardTheme;
  lastMove: { from: Square; to: Square } | null;
  arrows: BoardArrow[];
  moveBadge?: { square: Square; tier: MoveTier } | null;
  pendingPromotion: PendingPromotion | null;
  onAttemptMove: (from: Square, to: Square) => void;
  onConfirmPromotion: (piece: Exclude<PieceSymbol, 'k' | 'p'>) => void;
  onCancelPromotion: () => void;
  onSelectSound?: () => void;
  disabled?: boolean;
}

interface DragState {
  from: Square;
  pieceType: PieceSymbol;
  pieceColor: Side;
  clientX: number;
  clientY: number;
  moved: boolean;
  startX: number;
  startY: number;
}

function getArrowGeometry(
  from: Square,
  to: Square,
  orientation: Side
): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  headPoints: string;
} {
  const start = squareToCoords(from, orientation);
  const end = squareToCoords(to, orientation);

  const sx = start.col * 100 + 50;
  const sy = start.row * 100 + 50;
  const ex = end.col * 100 + 50;
  const ey = end.row * 100 + 50;

  const dx = ex - sx;
  const dy = ey - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  // Offset slightly from start center and leave clean room for the arrowhead
  const startOffset = 20;
  const headLength = 29;
  const headHalfWidth = 21;

  const x1 = sx + ux * startOffset;
  const y1 = sy + uy * startOffset;
  const tipX = ex - ux * 6;
  const tipY = ey - uy * 6;
  const x2 = tipX - ux * (headLength - 3);
  const y2 = tipY - uy * (headLength - 3);

  const baseX = tipX - ux * headLength;
  const baseY = tipY - uy * headLength;
  const perpX = -uy;
  const perpY = ux;

  const leftX = baseX + perpX * headHalfWidth;
  const leftY = baseY + perpY * headHalfWidth;
  const rightX = baseX - perpX * headHalfWidth;
  const rightY = baseY - perpY * headHalfWidth;

  return {
    x1,
    y1,
    x2,
    y2,
    headPoints: `${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`,
  };
}

export function ChessBoard({
  chess,
  orientation,
  theme,
  lastMove,
  arrows,
  moveBadge = null,
  pendingPromotion,
  onAttemptMove,
  onConfirmPromotion,
  onCancelPromotion,
  onSelectSound,
  disabled = false,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoverSquare, setHoverSquare] = useState<Square | null>(null);

  const turn = chess.turn();
  const inCheck = chess.isCheck();
  const boardMatrix = chess.board();

  // Locate king in check for clear crimson radial glow
  const checkedKingSquare = useMemo<Square | null>(() => {
    if (!inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = boardMatrix[r][c];
        if (p && p.type === 'k' && p.color === turn) {
          return p.square;
        }
      }
    }
    return null;
  }, [inCheck, boardMatrix, turn]);

  // Legal targets for the currently selected or dragged piece
  const activeOrigin = dragState?.from ?? selectedSquare;
  const legalTargets = useMemo<Map<Square, boolean>>(() => {
    const map = new Map<Square, boolean>();
    if (!activeOrigin || disabled) return map;
    const moves = chess.moves({ square: activeOrigin, verbose: true });
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, activeOrigin, disabled]);

  const getSquareFromPointer = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return coordsToSquare(col, row, orientation);
  };

  const handleSquarePointerDown = (square: Square, e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || pendingPromotion) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const piece = chess.get(square);

    // If clicking a legal target for an already-selected piece, move right away!
    if (selectedSquare && selectedSquare !== square && legalTargets.has(square)) {
      const origin = selectedSquare;
      setSelectedSquare(null);
      setHoverSquare(null);
      onAttemptMove(origin, square);
      return;
    }

    // If clicking a piece belonging to the side to move, select it and begin potential drag
    if (piece && piece.color === turn) {
      e.currentTarget.setPointerCapture(e.pointerId);
      if (selectedSquare !== square) {
        onSelectSound?.();
      }
      setSelectedSquare(square);
      setHoverSquare(square);
      setDragState({
        from: square,
        pieceType: piece.type,
        pieceColor: piece.color,
        clientX: e.clientX,
        clientY: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      });
      return;
    }

    // Otherwise clear selection
    setSelectedSquare(null);
    setHoverSquare(null);
  };

  const handleSquarePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    const moved = dragState.moved || dist > 6;
    const targetSq = getSquareFromPointer(e.clientX, e.clientY);
    setHoverSquare(targetSq);
    setDragState({
      ...dragState,
      clientX: e.clientX,
      clientY: e.clientY,
      moved,
    });
  };

  const handleSquarePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragState) return;
    const current = dragState;
    setDragState(null);
    setHoverSquare(null);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if not captured
    }

    if (current.moved) {
      const targetSq = getSquareFromPointer(e.clientX, e.clientY);
      if (targetSq && targetSq !== current.from && legalTargets.has(targetSq)) {
        setSelectedSquare(null);
        onAttemptMove(current.from, targetSq);
      } else {
        setSelectedSquare(null);
      }
    }
  };

  // Compute promotion picker positioning relative to board percentage
  const promotionCoords = pendingPromotion
    ? squareToCoords(pendingPromotion.to, orientation)
    : null;
  const promotionPieces: Exclude<PieceSymbol, 'k' | 'p'>[] = ['q', 'r', 'b', 'n'];

  return (
    <div
      className="relative w-full aspect-square rounded-lg overflow-hidden shadow-[0_12px_32px_rgba(28,26,23,0.14)] select-none touch-none"
      style={{
        border: `1px solid ${theme.frameColor}`,
        backgroundColor: theme.frameColor,
      }}
    >
      {/* 8x8 Square Grid */}
      <div
        ref={boardRef}
        className="grid grid-cols-8 grid-rows-8 w-full h-full"
        role="grid"
        aria-label="Chessboard"
      >
        {Array.from({ length: 64 }).map((_, index) => {
          const row = Math.floor(index / 8);
          const col = index % 8;
          const square = coordsToSquare(col, row, orientation);
          const piece = chess.get(square);
          const light = isLightSquare(square);

          const isLastMoveSq =
            lastMove !== null && (lastMove.from === square || lastMove.to === square);
          const isSelected = selectedSquare === square;
          const isLegalTarget = legalTargets.has(square);
          const isCaptureTarget = legalTargets.get(square) === true;
          const isHoveredTarget = dragState?.moved && hoverSquare === square && isLegalTarget;
          const isCheckedKing = checkedKingSquare === square;
          const isBeingDragged = dragState?.moved && dragState.from === square;

          let bgColor = light ? theme.lightSquare : theme.darkSquare;
          if (isLastMoveSq) {
            bgColor = light ? theme.lastMoveLight : theme.lastMoveDark;
          }
          if (isSelected) {
            bgColor = light ? theme.selectedLight : theme.selectedDark;
          }

          const coordColor = light ? theme.lightCoord : theme.darkCoord;
          const showRank = col === 0;
          const showFile = row === 7;
          const pieceLabel = piece
            ? `${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}`
            : 'empty';

          return (
            <button
              key={square}
              type="button"
              role="gridcell"
              aria-label={`${square} ${pieceLabel}`}
              onPointerDown={(e) => handleSquarePointerDown(square, e)}
              onPointerMove={handleSquarePointerMove}
              onPointerUp={handleSquarePointerUp}
              onPointerCancel={handleSquarePointerUp}
              className="relative w-full h-full p-0 border-0 outline-none focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]"
              style={{ backgroundColor: bgColor }}
            >
              {/* Check alert glow */}
              {isCheckedKing && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(220, 38, 38, 0.85) 0%, rgba(185, 28, 28, 0.5) 45%, rgba(185, 28, 28, 0) 74%)',
                  }}
                />
              )}

              {/* Hover border while dragging over a legal target */}
              {isHoveredTarget && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    boxShadow: 'inset 0 0 0 3px rgba(15, 107, 80, 0.7)',
                  }}
                />
              )}

              {/* Coordinates */}
              {showRank && (
                <span
                  className="absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-mono font-semibold leading-none pointer-events-none"
                  style={{ color: coordColor }}
                >
                  {square[1]}
                </span>
              )}
              {showFile && (
                <span
                  className="absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-mono font-semibold leading-none pointer-events-none"
                  style={{ color: coordColor }}
                >
                  {square[0]}
                </span>
              )}

              {/* Piece */}
              {piece && (
                <div
                  className={`absolute inset-[4%] flex items-center justify-center pointer-events-none transition-opacity duration-100 ${
                    isBeingDragged ? 'opacity-25' : 'opacity-100'
                  }`}
                >
                  <ChessPiece type={piece.type} color={piece.color} />
                </div>
              )}

              {/* Legal move dot or capture ring */}
              {isLegalTarget && !isCaptureTarget && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div
                    className="w-[26%] h-[26%] rounded-full"
                    style={{ backgroundColor: 'rgba(28, 26, 23, 0.24)' }}
                  />
                </div>
              )}
              {isLegalTarget && isCaptureTarget && (
                <div
                  className="absolute inset-[3%] rounded-full pointer-events-none"
                  style={{
                    border: '4px solid rgba(28, 26, 23, 0.26)',
                  }}
                />
              )}

              {/* Chess.com-style classification badge on destination square */}
              {moveBadge && moveBadge.square === square && !isBeingDragged && (
                <div className="absolute top-0.5 right-0.5 z-20 pointer-events-none drop-shadow-sm">
                  <MoveTierBadge
                    tier={moveBadge.tier}
                    size="sm"
                    className="ring-2 ring-white"
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Stockfish Best-Move SVG Arrow Overlay */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          aria-hidden="true"
        >
          {arrows.map((arrow, idx) => {
            const geom = getArrowGeometry(arrow.from, arrow.to, orientation);
            const isThreat = arrow.kind === 'threat';
            const color =
              arrow.kind === 'best'
                ? '#0F6B50'
                : arrow.kind === 'threat'
                  ? '#B91C1C'
                  : arrow.kind === 'preview'
                    ? '#B45309'
                    : '#475569';
            const opacity =
              arrow.kind === 'best'
                ? 0.86
                : arrow.kind === 'threat'
                  ? 0.78
                  : arrow.kind === 'preview'
                    ? 0.84
                    : 0.42;
            const strokeWidth =
              arrow.kind === 'best'
                ? 17
                : arrow.kind === 'threat'
                  ? 13
                  : arrow.kind === 'preview'
                    ? 15
                    : 12;

            return (
              <g
                key={`${arrow.kind}-${arrow.from}-${arrow.to}-${idx}`}
                opacity={opacity}
                style={{ transition: 'opacity 160ms ease' }}
              >
                <line
                  x1={geom.x1}
                  y1={geom.y1}
                  x2={geom.x2}
                  y2={geom.y2}
                  stroke={color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={isThreat ? '24 18' : undefined}
                />
                <polygon points={geom.headPoints} fill={color} />
              </g>
            );
          })}
        </svg>
      )}

      {/* Floating dragged piece */}
      {dragState?.moved && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{
            left: dragState.clientX,
            top: dragState.clientY,
            width: boardRef.current ? boardRef.current.getBoundingClientRect().width / 8 : 64,
            height: boardRef.current ? boardRef.current.getBoundingClientRect().width / 8 : 64,
            transform: 'translate(-50%, -56%) scale(1.1)',
          }}
        >
          <ChessPiece type={dragState.pieceType} color={dragState.pieceColor} />
        </div>
      )}

      {/* Pawn Promotion Picker */}
      {pendingPromotion && promotionCoords && (
        <div
          className="absolute inset-0 z-30 bg-[rgba(28,26,23,0.45)] flex items-center justify-center"
          onClick={onCancelPromotion}
        >
          <div
            className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg shadow-xl p-2 flex flex-col gap-1.5"
            style={{
              position: 'absolute',
              left: `${(promotionCoords.col / 8) * 100}%`,
              top: promotionCoords.row === 0 ? '2%' : undefined,
              bottom: promotionCoords.row === 7 ? '2%' : undefined,
              width: '12.5%',
              minWidth: '52px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {promotionPieces.map((pieceType) => (
              <button
                key={pieceType}
                type="button"
                onClick={() => onConfirmPromotion(pieceType)}
                className="w-full aspect-square rounded-md hover:bg-[var(--color-surface-muted)] transition-colors flex items-center justify-center p-1"
                aria-label={`Promote to ${pieceType}`}
              >
                <ChessPiece type={pieceType} color={pendingPromotion.color} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
