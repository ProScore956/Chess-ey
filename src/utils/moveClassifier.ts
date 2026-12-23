import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type {
  MoveClassification,
  MoveTier,
  PositionEval,
  ScoreValue,
  Side,
} from '../types/chess';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

/**
 * Converts a centipawn/mate evaluation (White's perspective) into a 0..1 win probability
 * from the perspective of `side`, using the standard Lichess/Chess.com logistic curve.
 */
export function scoreToWinProb(score: ScoreValue, side: Side): number {
  const sign = side === 'w' ? 1 : -1;
  if (score.type === 'mate') {
    if (score.value === 0) return 0.5;
    return score.value * sign > 0 ? 1 : 0;
  }
  const cp = score.value * sign;
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 1 / (1 + Math.exp(-0.00368208 * clamped));
}

/**
 * Converts a single move's expected-points loss (0..1) to a 0..100 accuracy score.
 */
export function accuracyFromWinLoss(winLoss: number): number {
  const lossPct = Math.max(0, Math.min(1, winLoss)) * 100;
  const raw = 103.1668 * Math.exp(-0.04354 * lossPct) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function getEffectiveCp(score: ScoreValue, side: Side): number {
  const sign = side === 'w' ? 1 : -1;
  if (score.type === 'mate') {
    if (score.value === 0) return 0;
    const plies = Math.abs(score.value);
    const val = 10000 - plies * 100;
    return score.value * sign > 0 ? val : -val;
  }
  return score.value * sign;
}

/**
 * Checks if `pieceSquare` is currently attacked and insufficiently defended
 * by `ownerColor` (i.e. offering material of value >= 3, or losing exchange).
 */
function isPieceHangingOrSacrificed(
  chess: Chess,
  square: Square,
  ownerColor: Side
): boolean {
  const piece = chess.get(square);
  if (!piece || piece.color !== ownerColor || piece.type === 'k') return false;
  const pieceVal = PIECE_VALUES[piece.type];
  if (pieceVal < 3) return false;

  const enemyColor: Side = ownerColor === 'w' ? 'b' : 'w';
  const attackers = chess.attackers(square, enemyColor);
  if (attackers.length === 0) return false;

  const defenders = chess.attackers(square, ownerColor);
  // Completely undefended piece attacked by enemy
  if (defenders.length === 0) return true;

  // Attacked by a strictly lower-value piece (e.g. pawn attacks Knight, Knight attacks Rook, Rook attacks Queen)
  for (const atkSq of attackers) {
    const atkPiece = chess.get(atkSq);
    if (atkPiece && PIECE_VALUES[atkPiece.type] < pieceVal) {
      return true;
    }
  }

  // More attackers than defenders
  return attackers.length > defenders.length;
}

/**
 * Detects whether playing `san` from `fenBefore` constitutes a genuine piece sacrifice
 * (either the moved piece lands on an attacked/hanging square worth more than what it captured,
 * or leaves another own non-pawn piece worth >= 3 newly hanging!).
 */
export function detectPieceSacrifice(
  fenBefore: string,
  from: Square,
  to: Square,
  san: string
): boolean {
  try {
    const before = new Chess(fenBefore);
    const moverColor = before.turn();
    const movingPiece = before.get(from);
    if (!movingPiece) return false;

    // Collect pieces already hanging before this move so we don't double-count passive hangs
    const hangingBefore = new Set<Square>();
    for (const row of before.board()) {
      for (const cell of row) {
        if (cell && cell.color === moverColor && cell.type !== 'k' && PIECE_VALUES[cell.type] >= 3) {
          if (isPieceHangingOrSacrificed(before, cell.square, moverColor)) {
            hangingBefore.add(cell.square);
          }
        }
      }
    }

    const after = new Chess(fenBefore);
    const move = after.move(san);
    if (!move) return false;

    // Exclude promotions from "sacrifice" classification
    if (move.isPromotion()) return false;

    const capturedVal = move.captured ? PIECE_VALUES[move.captured] : 0;
    const movedVal = PIECE_VALUES[move.piece];

    // Case 1: The moved piece (minor/major) is left hanging/sacrificed and captured strictly less material
    if (
      movedVal >= 3 &&
      capturedVal < movedVal &&
      isPieceHangingOrSacrificed(after, to, moverColor)
    ) {
      return true;
    }

    // Case 2: Moving another piece deliberately leaves a different valuable piece (>= 3) newly hanging
    for (const row of after.board()) {
      for (const cell of row) {
        if (
          cell &&
          cell.color === moverColor &&
          cell.square !== to &&
          cell.type !== 'k' &&
          PIECE_VALUES[cell.type] >= 3 &&
          !hangingBefore.has(cell.square) &&
          isPieceHangingOrSacrificed(after, cell.square, moverColor)
        ) {
          // Make sure we didn't just capture equal or higher value than what's offered
          if (capturedVal < PIECE_VALUES[cell.type]) {
            return true;
          }
        }
      }
    }

    return false;
  } catch {
    return false;
  }
}

export interface ClassifyMoveInput {
  moveIndex: number;
  fenBefore: string;
  fenAfter: string;
  from: Square;
  to: Square;
  san: string;
  side: Side;
  evalBefore: PositionEval;
  evalAfter: PositionEval;
  prevClassification?: MoveClassification | null;
}

export function classifyMove(input: ClassifyMoveInput): MoveClassification {
  const {
    moveIndex,
    fenBefore,
    fenAfter,
    from,
    to,
    san,
    side,
    evalBefore,
    evalAfter,
    prevClassification,
  } = input;

  const afterBoard = new Chess(fenAfter);
  const beforeBoard = new Chess(fenBefore);
  const legalMoveCount = beforeBoard.moves().length;

  const topLineBefore = evalBefore.lines[0] ?? null;
  const secondLineBefore = evalBefore.lines[1] ?? null;
  const isEngineBest =
    topLineBefore !== null &&
    topLineBefore.from === from &&
    topLineBefore.to === to;

  // Handle terminal positions cleanly
  let scoreAfterNormalized = evalAfter.score;
  if (afterBoard.isCheckmate()) {
    scoreAfterNormalized = { type: 'mate', value: side === 'w' ? 0 : 0 };
  }

  const winProbBefore = scoreToWinProb(evalBefore.score, side);
  const winProbAfter = afterBoard.isCheckmate()
    ? 1
    : afterBoard.isDraw() || afterBoard.isStalemate()
      ? 0.5
      : scoreToWinProb(scoreAfterNormalized, side);

  const winLoss = Math.max(0, winProbBefore - winProbAfter);
  const cpBefore = getEffectiveCp(evalBefore.score, side);
  const cpAfter = afterBoard.isCheckmate()
    ? 10000
    : afterBoard.isDraw() || afterBoard.isStalemate()
      ? 0
      : getEffectiveCp(scoreAfterNormalized, side);
  const cpLoss = isEngineBest ? 0 : Math.max(0, cpBefore - cpAfter);
  const accuracy = isEngineBest ? 100 : accuracyFromWinLoss(winLoss);

  // Gap to 2nd best engine move (helps detect Great '!' only moves)
  const secondWinProb = secondLineBefore
    ? scoreToWinProb(secondLineBefore.score, side)
    : null;
  const gapToSecond =
    secondWinProb !== null ? winProbBefore - secondWinProb : 0;

  // Check if previous opponent move was a blunder/mistake (helps detect Miss '×')
  const opponentJustBlundered =
    prevClassification !== null &&
    prevClassification !== undefined &&
    (prevClassification.tier === 'blunder' || prevClassification.tier === 'mistake');

  // Check if the position went from winning to losing / allowed forced mate
  const allowedMate =
    evalAfter.score.type === 'mate' &&
    evalAfter.score.value !== 0 &&
    (side === 'w' ? evalAfter.score.value < 0 : evalAfter.score.value > 0) &&
    !(
      evalBefore.score.type === 'mate' &&
      (side === 'w' ? evalBefore.score.value < 0 : evalBefore.score.value > 0)
    );

  const missedMate =
    evalBefore.score.type === 'mate' &&
    evalBefore.score.value !== 0 &&
    (side === 'w' ? evalBefore.score.value > 0 : evalBefore.score.value < 0) &&
    !(
      evalAfter.score.type === 'mate' &&
      (side === 'w' ? evalAfter.score.value > 0 : evalAfter.score.value < 0)
    ) &&
    !afterBoard.isCheckmate();

  let tier: MoveTier;
  let reason: string;

  const isSac =
    !afterBoard.isCheckmate() &&
    winLoss <= 0.03 &&
    winProbAfter >= 0.45 &&
    detectPieceSacrifice(fenBefore, from, to, san);

  if (afterBoard.isCheckmate()) {
    tier = 'best';
    reason = 'Delivers checkmate';
  } else if (legalMoveCount === 1) {
    tier = 'best';
    reason = 'Only legal move';
  } else if (isSac && (isEngineBest || winLoss <= 0.02)) {
    tier = 'brilliant';
    reason = 'Strong piece sacrifice that maintains or gains the advantage';
  } else if (
    isEngineBest &&
    secondLineBefore !== null &&
    gapToSecond >= 0.14 &&
    winProbAfter >= 0.42 &&
    !(winProbBefore > 0.92 && secondWinProb !== null && secondWinProb > 0.72)
  ) {
    tier = 'great';
    reason = 'Only strong move in this position';
  } else if (isEngineBest || winLoss <= 0.008) {
    tier = 'best';
    reason = isEngineBest
      ? 'Top choice by Stockfish'
      : 'Virtually equal to the top engine move';
  } else if (
    !allowedMate &&
    (opponentJustBlundered || missedMate || winProbBefore >= 0.78) &&
    winLoss >= 0.14 &&
    winProbAfter >= 0.35
  ) {
    tier = 'miss';
    reason = missedMate
      ? 'Missed a forced checkmate'
      : opponentJustBlundered
        ? 'Missed a chance to punish the opponent’s error'
        : 'Missed a strong winning continuation';
  } else if (allowedMate || winLoss >= 0.2) {
    tier = 'blunder';
    reason = allowedMate
      ? 'Allows a forced checkmate'
      : 'Loses significant winning chances';
  } else if (winLoss >= 0.1) {
    tier = 'mistake';
    reason = 'Noticeably weakens the position';
  } else if (winLoss >= 0.05) {
    tier = 'inaccuracy';
    reason = 'Gives the opponent a small opportunity';
  } else if (winLoss >= 0.022) {
    tier = 'good';
    reason = 'A solid, playable move';
  } else {
    tier = 'excellent';
    reason = 'Very close to the engine’s best move';
  }

  return {
    moveIndex,
    side,
    san,
    tier,
    winProbBefore,
    winProbAfter,
    winLoss,
    cpLoss,
    accuracy,
    evalAfter: scoreAfterNormalized,
    bestSan: topLineBefore?.bestSan ?? null,
    bestExplanation: topLineBefore?.explanation ?? null,
    reason,
  };
}

export function computeAverageAccuracy(
  classifications: MoveClassification[],
  side: Side
): number | null {
  const moves = classifications.filter((c) => c.side === side);
  if (moves.length === 0) return null;
  const sum = moves.reduce((acc, m) => acc + m.accuracy, 0);
  return Math.round((sum / moves.length) * 10) / 10;
}
