import { Chess } from 'chess.js';
import { StockfishService } from './stockfishEngine';
import type { HistoryEntry, MoveClassification, PositionEval } from '../types/chess';
import { classifyMove } from '../utils/moveClassifier';

export interface ReviewCallbacks {
  onProgress: (completed: number, total: number) => void;
  onEvalCached: (posEval: PositionEval) => void;
  onClassified: (classification: MoveClassification) => void;
  onComplete: () => void;
  onError: (message: string) => void;
}

export interface ReviewHandle {
  cancel: () => void;
}

const REVIEW_DEPTH = 13;

function evaluateSingleFen(
  service: StockfishService,
  fen: string,
  depth: number
): Promise<PositionEval> {
  let board: Chess;
  try {
    board = new Chess(fen);
  } catch {
    return Promise.resolve({
      fen,
      depth: 0,
      lines: [],
      score: { type: 'cp', value: 0 },
    });
  }
  if (board.isCheckmate()) {
    return Promise.resolve({
      fen,
      depth: 0,
      lines: [],
      score: { type: 'mate', value: 0 },
    });
  }
  if (board.isDraw() || board.isStalemate()) {
    return Promise.resolve({
      fen,
      depth: 0,
      lines: [],
      score: { type: 'cp', value: 0 },
    });
  }

  return new Promise<PositionEval>((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Evaluation timed out'));
      }
    }, 15000);

    service.analyzeWithCallback(fen, depth, 3, (update) => {
      if (update.isDone && !settled) {
        settled = true;
        window.clearTimeout(timeout);
        const topScore = update.lines[0]?.score ?? { type: 'cp', value: 0 };
        resolve({
          fen,
          depth: update.depth,
          lines: update.lines,
          score: topScore,
        });
      }
    });
  });
}

export function startGameReview(
  history: HistoryEntry[],
  existingCache: Map<string, PositionEval>,
  callbacks: ReviewCallbacks
): ReviewHandle {
  let cancelled = false;
  const totalPositions = history.length;

  let worker: StockfishService | null = null;
  try {
    worker = new StockfishService(
      () => {},
      (err) => {
        if (!cancelled) {
          callbacks.onError(err);
        }
      }
    );
  } catch {
    callbacks.onError('Could not start review engine.');
    return { cancel: () => {} };
  }

  const run = async () => {
    const evals: (PositionEval | null)[] = new Array(totalPositions).fill(null);

    try {
      for (let i = 0; i < totalPositions; i++) {
        if (cancelled) break;
        const entry = history[i];
        const cached = existingCache.get(entry.fen);

        let posEval: PositionEval;
        let isEntryOver = false;
        try {
          isEntryOver = new Chess(entry.fen).isGameOver();
        } catch {
          isEntryOver = true;
        }
        if (cached && cached.depth >= REVIEW_DEPTH && cached.lines.length >= 1) {
          posEval = cached;
        } else if (cached && (isEntryOver || cached.depth >= REVIEW_DEPTH)) {
          posEval = cached;
        } else {
          posEval = await evaluateSingleFen(worker!, entry.fen, REVIEW_DEPTH);
          if (cancelled) break;
          callbacks.onEvalCached(posEval);
        }

        evals[i] = posEval;
        callbacks.onProgress(i + 1, totalPositions);

        // As soon as position i >= 1 and position i-1 are evaluated, classify move i immediately
        if (i >= 1 && evals[i - 1] && entry.san && entry.from && entry.to && entry.color) {
          const prevEntryEval = evals[i - 1]!;
          const prevMoveClass =
            i >= 2 && evals[i - 2] && history[i - 1].san && history[i - 1].from && history[i - 1].to && history[i - 1].color
              ? classifyMove({
                  moveIndex: i - 1,
                  fenBefore: history[i - 2].fen,
                  fenAfter: history[i - 1].fen,
                  from: history[i - 1].from!,
                  to: history[i - 1].to!,
                  san: history[i - 1].san!,
                  side: history[i - 1].color!,
                  evalBefore: evals[i - 2]!,
                  evalAfter: prevEntryEval,
                })
              : null;

          const classification = classifyMove({
            moveIndex: i,
            fenBefore: history[i - 1].fen,
            fenAfter: entry.fen,
            from: entry.from,
            to: entry.to,
            san: entry.san,
            side: entry.color,
            evalBefore: prevEntryEval,
            evalAfter: posEval,
            prevClassification: prevMoveClass,
          });
          callbacks.onClassified(classification);
        }
      }

      if (!cancelled) {
        callbacks.onComplete();
      }
    } catch (err) {
      if (!cancelled) {
        callbacks.onError(
          err instanceof Error ? err.message : 'Game review failed unexpectedly.'
        );
      }
    } finally {
      worker?.terminate();
      worker = null;
    }
  };

  void run();

  return {
    cancel: () => {
      cancelled = true;
      worker?.terminate();
      worker = null;
    },
  };
}
