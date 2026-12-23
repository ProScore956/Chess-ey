import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { ChessBot } from '../data/bots';
import { parseUciMove } from '../utils/chessHelpers';

const STOCKFISH_WORKER_PATH = '/stockfish/stockfish-19-lite-single.js';

export interface BotMoveChoice {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
}

function chooseWeightedIndex(weights: number[], count: number): number {
  const usable = weights.slice(0, count);
  while (usable.length < count) usable.push(0.05);
  const total = usable.reduce((sum, w) => sum + w, 0) || 1;
  let r = Math.random() * total;
  for (let i = 0; i < usable.length; i++) {
    r -= usable[i];
    if (r <= 0) return i;
  }
  return 0;
}

/**
 * Computes a single move calibrated strictly to the selected bot's Elo & style
 * using a dedicated short-lived Stockfish 19 Web Worker.
 */
export function computeBotMove(
  fen: string,
  bot: ChessBot,
  signal?: AbortSignal
): Promise<BotMoveChoice | null> {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return Promise.resolve(null);
  }

  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return Promise.resolve(null);
  if (legalMoves.length === 1) {
    const m = legalMoves[0];
    return Promise.resolve({ from: m.from, to: m.to, promotion: m.promotion });
  }

  // Low-Elo bots occasionally play a genuinely human beginner move
  if (bot.strength.randomMoveChance > 0 && Math.random() < bot.strength.randomMoveChance) {
    const [minDelay, maxDelay] = bot.strength.thinkDelayMs;
    const delay = minDelay + Math.random() * (maxDelay - minDelay);
    const nonMateFallback = legalMoves[Math.floor(Math.random() * legalMoves.length)];
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        if (signal?.aborted) resolve(null);
        else {
          resolve({
            from: nonMateFallback.from,
            to: nonMateFallback.to,
            promotion: nonMateFallback.promotion,
          });
        }
      }, delay);
      signal?.addEventListener('abort', () => {
        window.clearTimeout(timer);
        resolve(null);
      });
    });
  }

  const startTime = performance.now();
  const [minDelay, maxDelay] = bot.strength.thinkDelayMs;
  const targetThinkMs = minDelay + Math.random() * (maxDelay - minDelay);

  return new Promise<BotMoveChoice | null>((resolve) => {
    let settled = false;
    let worker: Worker | null = null;
    const pvMap = new Map<number, string>();
    let bestMoveUci: string | null = null;

    const cleanup = () => {
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        worker = null;
      }
    };

    const finishWithUci = (uci: string | null) => {
      if (settled) return;
      settled = true;
      cleanup();

      if (signal?.aborted) {
        resolve(null);
        return;
      }

      const parsed = uci ? parseUciMove(uci) : null;
      let choice: BotMoveChoice | null = null;

      if (parsed) {
        // Confirm legality via chess.js
        const matched = legalMoves.find(
          (m) =>
            m.from === parsed.from &&
            m.to === parsed.to &&
            (!m.promotion || m.promotion === (parsed.promotion ?? 'q'))
        );
        if (matched) {
          choice = {
            from: matched.from,
            to: matched.to,
            promotion: matched.promotion,
          };
        }
      }

      if (!choice) {
        const fb = legalMoves[0];
        choice = { from: fb.from, to: fb.to, promotion: fb.promotion };
      }

      const elapsed = performance.now() - startTime;
      const wait = Math.max(0, targetThinkMs - elapsed);
      if (wait > 20) {
        const t = window.setTimeout(() => {
          resolve(signal?.aborted ? null : choice);
        }, wait);
        signal?.addEventListener('abort', () => {
          window.clearTimeout(t);
          resolve(null);
        });
      } else {
        resolve(choice);
      }
    };

    const onAbort = () => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(null);
      }
    };

    if (signal?.aborted) {
      resolve(null);
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    const safetyTimeout = window.setTimeout(() => {
      finishWithUci(bestMoveUci ?? pvMap.get(1) ?? null);
    }, 10000);

    try {
      worker = new Worker(STOCKFISH_WORKER_PATH);
    } catch {
      window.clearTimeout(safetyTimeout);
      finishWithUci(null);
      return;
    }

    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      window.clearTimeout(safetyTimeout);
      finishWithUci(null);
    };

    worker.onmessage = (event: MessageEvent<string>) => {
      if (settled || signal?.aborted) return;
      const raw = typeof event.data === 'string' ? event.data : String(event.data ?? '');
      const lines = raw.split(/\r?\n/);

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        if (trimmed === 'readyok') {
          worker?.postMessage(`position fen ${fen}`);
          worker?.postMessage(`go depth ${bot.strength.depth}`);
          continue;
        }

        if (trimmed.startsWith('info ') && trimmed.includes(' pv ')) {
          const mpvMatch = trimmed.match(/\bmultipv (\d+)/);
          const pvMatch = trimmed.match(/\bpv (\S+)/);
          if (pvMatch) {
            const idx = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
            pvMap.set(idx, pvMatch[1]);
          }
          continue;
        }

        if (trimmed.startsWith('bestmove')) {
          window.clearTimeout(safetyTimeout);
          const match = trimmed.match(/^bestmove (\S+)/);
          bestMoveUci = match && match[1] !== '(none)' ? match[1] : null;

          // Choose weighted PV line for human-like weaker/club bots
          const sortedPv = Array.from(pvMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([, uci]) => uci);

          if (sortedPv.length > 1 && bot.strength.pvWeights.length > 1) {
            const pickIdx = chooseWeightedIndex(bot.strength.pvWeights, sortedPv.length);
            finishWithUci(sortedPv[pickIdx] ?? bestMoveUci);
          } else {
            finishWithUci(bestMoveUci ?? sortedPv[0] ?? null);
          }
          return;
        }
      }
    };

    worker.postMessage('uci');
    worker.postMessage('setoption name Hash value 16');
    worker.postMessage(`setoption name MultiPV value ${bot.strength.multiPv}`);

    if (bot.strength.uciElo !== undefined) {
      worker.postMessage('setoption name UCI_LimitStrength value true');
      worker.postMessage(`setoption name UCI_Elo value ${bot.strength.uciElo}`);
    } else if (bot.strength.skillLevel !== undefined) {
      worker.postMessage(`setoption name Skill Level value ${bot.strength.skillLevel}`);
    }

    worker.postMessage('isready');
  });
}
