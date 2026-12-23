import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { GameOutcome, HistoryEntry, ScoreValue, Side } from '../types/chess';

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const START_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function parseUciMove(uci: string): {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
} | null {
  if (!uci || uci.length < 4) return null;
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promo = uci.length >= 5 ? (uci[4] as PieceSymbol) : undefined;
  if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to)) return null;
  return {
    from,
    to,
    promotion: promo && ['q', 'r', 'b', 'n'].includes(promo) ? promo : undefined,
  };
}

export function describeMove(fen: string, uci: string): {
  san: string;
  explanation: string;
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
} | null {
  const parsed = parseUciMove(uci);
  if (!parsed) return null;

  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    if (!move) return null;

    const sideLabel = move.color === 'w' ? 'White' : 'Black';
    let explanation: string;

    if (move.isKingsideCastle()) {
      explanation = `${sideLabel} castles kingside`;
    } else if (move.isQueensideCastle()) {
      explanation = `${sideLabel} castles queenside`;
    } else if (move.isPromotion() && move.promotion) {
      const promoName = PIECE_NAMES[move.promotion];
      explanation = move.isCapture()
        ? `Pawn captures on ${move.to} and promotes to ${promoName}`
        : `Pawn moves to ${move.to} and promotes to ${promoName}`;
    } else if (move.isEnPassant()) {
      explanation = `Pawn captures en passant on ${move.to}`;
    } else if (move.isCapture()) {
      explanation = `${PIECE_NAMES[move.piece]} on ${move.from} captures on ${move.to}`;
    } else {
      explanation = `${PIECE_NAMES[move.piece]} from ${move.from} to ${move.to}`;
    }

    if (chess.isCheckmate()) {
      explanation += ' (Checkmate)';
    } else if (chess.isCheck()) {
      explanation += ' (Check)';
    }

    return {
      san: move.san,
      explanation,
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    };
  } catch {
    return null;
  }
}

export function convertPvToSan(fen: string, pvUci: string[], maxMoves = 8): string[] {
  const out: string[] = [];
  try {
    const chess = new Chess(fen);
    const limit = Math.min(pvUci.length, maxMoves);
    for (let i = 0; i < limit; i++) {
      const parsed = parseUciMove(pvUci[i]);
      if (!parsed) break;
      const move = chess.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion,
      });
      if (!move) break;
      out.push(move.san);
    }
  } catch {
    return out;
  }
  return out;
}

export function formatScore(score: ScoreValue): string {
  if (score.type === 'mate') {
    if (score.value === 0) return '0.00';
    return score.value > 0 ? `M${score.value}` : `-M${Math.abs(score.value)}`;
  }
  const pawns = score.value / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

export function formatScoreDetailed(score: ScoreValue): string {
  if (score.type === 'mate') {
    if (score.value === 0) return 'Mate';
    const plies = Math.abs(score.value);
    const side = score.value > 0 ? 'White' : 'Black';
    return `${side} mates in ${plies}`;
  }
  const pawns = score.value / 100;
  if (Math.abs(pawns) < 0.03) return '0.00';
  return pawns > 0 ? `+${pawns.toFixed(2)}` : pawns.toFixed(2);
}

export function getAdvantageSummary(score: ScoreValue): string {
  if (score.type === 'mate') {
    if (score.value === 0) return 'Checkmate';
    const side = score.value > 0 ? 'White' : 'Black';
    return `Forced mate for ${side}`;
  }
  const absCp = Math.abs(score.value);
  const side = score.value >= 0 ? 'White' : 'Black';

  if (absCp < 30) return 'Roughly equal position';
  if (absCp < 90) return `Slight edge for ${side}`;
  if (absCp < 220) return `Clear advantage for ${side}`;
  if (absCp < 450) return `Strong advantage for ${side}`;
  return `Winning position for ${side}`;
}

/**
 * Maps a centipawn/mate score (from White's perspective) to a 0–100% bar height for White.
 * Smooth logistic curve matching standard chess analysis boards.
 */
export function getEvalBarWhitePercent(score: ScoreValue | null, outcome: GameOutcome | null): number {
  if (outcome) {
    if (outcome.type === 'checkmate' && outcome.winner) {
      return outcome.winner === 'w' ? 100 : 0;
    }
    return 50;
  }
  if (!score) return 50;
  if (score.type === 'mate') {
    return score.value > 0 ? 97 : 3;
  }
  const clamped = Math.max(-1200, Math.min(1200, score.value));
  const winChance = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(4, Math.min(96, winChance));
}

export function getCapturedPieces(chess: Chess): {
  capturedByWhite: Exclude<PieceSymbol, 'k'>[];
  capturedByBlack: Exclude<PieceSymbol, 'k'>[];
  materialDiff: number; // positive = White ahead
} {
  const remaining: Record<Side, Record<Exclude<PieceSymbol, 'k'>, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece) continue;
      if (piece.type !== 'k') {
        remaining[piece.color][piece.type] += 1;
        if (piece.color === 'w') whiteMaterial += PIECE_VALUES[piece.type];
        else blackMaterial += PIECE_VALUES[piece.type];
      }
    }
  }

  const order: Exclude<PieceSymbol, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: Exclude<PieceSymbol, 'k'>[] = [];
  const capturedByBlack: Exclude<PieceSymbol, 'k'>[] = [];

  for (const p of order) {
    const missingBlack = Math.max(0, START_COUNTS[p] - remaining.b[p]);
    const missingWhite = Math.max(0, START_COUNTS[p] - remaining.w[p]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(p);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(p);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    materialDiff: whiteMaterial - blackMaterial,
  };
}

export function getGameOutcome(chess: Chess): GameOutcome | null {
  if (chess.isCheckmate()) {
    const winner: Side = chess.turn() === 'w' ? 'b' : 'w';
    return {
      type: 'checkmate',
      winner,
      reason: `Checkmate — ${winner === 'w' ? 'White' : 'Black'} wins`,
    };
  }
  if (chess.isStalemate()) {
    return {
      type: 'stalemate',
      reason: 'Draw by stalemate',
    };
  }
  if (chess.isInsufficientMaterial()) {
    return {
      type: 'draw',
      reason: 'Draw by insufficient material',
    };
  }
  if (chess.isThreefoldRepetition()) {
    return {
      type: 'draw',
      reason: 'Draw by threefold repetition',
    };
  }
  if (chess.isDrawByFiftyMoves()) {
    return {
      type: 'draw',
      reason: 'Draw by fifty-move rule',
    };
  }
  if (chess.isDraw()) {
    return {
      type: 'draw',
      reason: 'Draw',
    };
  }
  return null;
}

export function squareToCoords(
  square: Square,
  orientation: Side
): { col: number; row: number } {
  const fileIndex = square.charCodeAt(0) - 97; // 0..7 ('a'..'h')
  const rankNum = parseInt(square[1], 10); // 1..8
  if (orientation === 'w') {
    return { col: fileIndex, row: 8 - rankNum };
  }
  return { col: 7 - fileIndex, row: rankNum - 1 };
}

export function coordsToSquare(col: number, row: number, orientation: Side): Square {
  const file = orientation === 'w' ? FILES[col] : FILES[7 - col];
  const rank = orientation === 'w' ? String(8 - row) : String(row + 1);
  return `${file}${rank}` as Square;
}

export function isLightSquare(square: Square): boolean {
  const fileIndex = square.charCodeAt(0) - 97;
  const rankIndex = parseInt(square[1], 10) - 1;
  return (fileIndex + rankIndex) % 2 === 1;
}

/**
 * Generates a null-move FEN (flips side to move, clears en-passant) so Stockfish
 * can calculate the opponent's strongest threat if the current side passed.
 * Returns null if the side to move is in check or the swapped position is invalid.
 */
export function makeNullMoveFen(fen: string): string | null {
  try {
    const chess = new Chess(fen);
    if (chess.isGameOver() || chess.isCheck()) return null;

    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) return null;
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-'; // clear en passant
    const nullFen = parts.join(' ');

    // Confirm resulting position is legal (opponent king is not already attacked)
    const test = new Chess(nullFen);
    if (test.isGameOver()) return null;
    return nullFen;
  } catch {
    return null;
  }
}

export interface ParsedImportResult {
  kind: 'pgn' | 'fen';
  initialFen: string;
  history: HistoryEntry[];
  title: string;
}

export function parsePgnOrFen(raw: string): ParsedImportResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Paste a PGN game or a FEN position first.');
  }

  // Try FEN first if it looks like a single-line FEN string (contains '/' and no move list dots/brackets)
  const looksLikeFen =
    !trimmed.includes('\n') &&
    trimmed.split('/').length === 8 &&
    !trimmed.includes('[') &&
    !trimmed.includes('1.');

  if (looksLikeFen) {
    const parts = trimmed.split(/\s+/);
    const normalizedFen =
      parts.length === 4 ? `${trimmed} 0 1` : parts.length >= 2 ? trimmed : '';
    const board = new Chess(normalizedFen);
    const validFen = board.fen();
    return {
      kind: 'fen',
      initialFen: validFen,
      history: [
        {
          fen: validFen,
          san: null,
          from: null,
          to: null,
          color: null,
          piece: null,
          moveNumber: 0,
        },
      ],
      title: `Custom position (${board.turn() === 'w' ? 'White' : 'Black'} to move)`,
    };
  }

  // Parse as PGN
  const loader = new Chess();
  loader.loadPgn(trimmed, { strict: false });

  const headers = loader.getHeaders();
  const initialFen = headers.FEN ? new Chess(headers.FEN).fen() : new Chess().fen();
  const verboseMoves = loader.history({ verbose: true });

  if (verboseMoves.length === 0 && !headers.FEN) {
    // Fallback: try parsing as FEN one more time in case user pasted FEN with extra spaces
    try {
      const board = new Chess(trimmed);
      const validFen = board.fen();
      return {
        kind: 'fen',
        initialFen: validFen,
        history: [
          {
            fen: validFen,
            san: null,
            from: null,
            to: null,
            color: null,
            piece: null,
            moveNumber: 0,
          },
        ],
        title: `Custom position (${board.turn() === 'w' ? 'White' : 'Black'} to move)`,
      };
    } catch {
      throw new Error('Could not recognize a valid PGN game or FEN position.');
    }
  }

  const replay = new Chess(initialFen);
  const history: HistoryEntry[] = [
    {
      fen: initialFen,
      san: null,
      from: null,
      to: null,
      color: null,
      piece: null,
      moveNumber: 0,
    },
  ];

  for (let i = 0; i < verboseMoves.length; i++) {
    const vm = verboseMoves[i];
    const played = replay.move({
      from: vm.from,
      to: vm.to,
      promotion: vm.promotion,
    });
    if (!played) break;
    history.push({
      fen: replay.fen(),
      san: played.san,
      from: played.from,
      to: played.to,
      color: played.color,
      piece: played.piece,
      captured: played.captured,
      moveNumber: Math.floor((i + 1) / 2) + 1,
    });
  }

  const whiteName = headers.White && headers.White !== '?' ? headers.White : 'White';
  const blackName = headers.Black && headers.Black !== '?' ? headers.Black : 'Black';
  const title =
    headers.Event && headers.Event !== '?' && whiteName === 'White' && blackName === 'Black'
      ? headers.Event
      : `${whiteName} vs ${blackName}`;

  return {
    kind: 'pgn',
    initialFen,
    history,
    title,
  };
}

export function buildFenFromGrid(
  grid: ({ type: PieceSymbol; color: Side } | null)[][],
  turn: Side,
  castling: { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean }
): { fen: string | null; error: string | null } {
  let whiteKings = 0;
  let blackKings = 0;
  let badPawn = false;

  const ranks: string[] = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rankStr = '';
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      if (!cell) {
        empty++;
      } else {
        if (empty > 0) {
          rankStr += String(empty);
          empty = 0;
        }
        if (cell.type === 'k') {
          if (cell.color === 'w') whiteKings++;
          else blackKings++;
        }
        if (cell.type === 'p' && (r === 0 || r === 7)) {
          badPawn = true;
        }
        rankStr += cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
      }
    }
    if (empty > 0) rankStr += String(empty);
    ranks.push(rankStr);
  }

  if (whiteKings !== 1 || blackKings !== 1) {
    return {
      fen: null,
      error: 'Place exactly one White king and one Black king on the board.',
    };
  }
  if (badPawn) {
    return {
      fen: null,
      error: 'Pawns cannot sit on the first or eighth rank.',
    };
  }

  const castleStr =
    `${castling.wK ? 'K' : ''}${castling.wQ ? 'Q' : ''}${castling.bK ? 'k' : ''}${castling.bQ ? 'q' : ''}` ||
    '-';
  const candidateFen = `${ranks.join('/')} ${turn} ${castleStr} - 0 1`;

  try {
    const validated = new Chess(candidateFen);
    return { fen: validated.fen(), error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('attack')) {
      return {
        fen: null,
        error: 'The side not to move cannot already be left in check.',
      };
    }
    return {
      fen: null,
      error: 'This position is not legal. Adjust the pieces or side to move.',
    };
  }
}

