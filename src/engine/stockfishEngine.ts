import { Chess } from 'chess.js';
import { convertPvToSan, describeMove } from '../utils/chessHelpers';
import type { EngineLine, ScoreValue, Side } from '../types/chess';

export interface AnalysisUpdate {
  fen: string;
  depth: number;
  targetDepth: number;
  lines: EngineLine[];
  isDone: boolean;
}

type UpdateCallback = (update: AnalysisUpdate) => void;
type ErrorCallback = (message: string) => void;

interface PendingSearch {
  fen: string;
  depth: number;
  multiPv: number;
  mode: 'main' | 'threat';
  originFen?: string; // original position FEN when running null-move threat search
}

type ThreatCallback = (threat: {
  fen: string;
  depth: number;
  pvUci: string[];
  score: ScoreValue;
  threatSide: Side;
} | null) => void;

const STOCKFISH_WORKER_PATH = '/stockfish/stockfish-19-lite-single.js';

export class StockfishService {
  private worker: Worker | null = null;
  private isUciReady = false;
  private isSearching = false;
  private waitingForReadyOk = false;
  private pendingSearch: PendingSearch | null = null;
  private activeSearch: PendingSearch | null = null;
  private activeLines: Map<number, EngineLine> = new Map();
  private maxDepthSeen = 0;
  private onUpdate: UpdateCallback;
  private onError: ErrorCallback;
  private onThreat: ThreatCallback | null = null;
  private oneShotCallback: UpdateCallback | null = null;
  private lastEmitTime = 0;
  private disposed = false;

  constructor(
    onUpdate: UpdateCallback,
    onError: ErrorCallback,
    onThreat?: ThreatCallback
  ) {
    this.onUpdate = onUpdate;
    this.onError = onError;
    this.onThreat = onThreat ?? null;
    this.initWorker();
  }

  private initWorker(): void {
    try {
      const worker = new Worker(STOCKFISH_WORKER_PATH);
      this.worker = worker;

      worker.onmessage = (event: MessageEvent<string>) => {
        if (this.disposed) return;
        const raw = typeof event.data === 'string' ? event.data : String(event.data ?? '');
        const lines = raw.split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed) this.handleEngineLine(trimmed);
        }
      };

      worker.onerror = (event: ErrorEvent) => {
        event.preventDefault();
        if (this.disposed) return;
        this.onError('Could not load the Stockfish engine in this browser.');
      };

      this.send('uci');
      this.send('setoption name Hash value 32');
      this.send('setoption name MultiPV value 3');
      this.send('isready');
    } catch {
      this.onError('Web Workers are unavailable in this browser.');
    }
  }

  private send(cmd: string): void {
    if (!this.worker || this.disposed) return;
    this.worker.postMessage(cmd);
  }

  private handleEngineLine(line: string): void {
    if (line === 'uciok') {
      return;
    }

    if (line === 'readyok') {
      this.isUciReady = true;
      this.waitingForReadyOk = false;
      this.isSearching = false;

      if (this.pendingSearch) {
        const next = this.pendingSearch;
        this.pendingSearch = null;
        this.startSearch(next);
      }
      return;
    }

    // Ignore info/bestmove lines while waiting for a readyok barrier from a cancelled search
    if (this.waitingForReadyOk) {
      return;
    }

    if (line.startsWith('bestmove')) {
      this.isSearching = false;
      if (this.pendingSearch) {
        const next = this.pendingSearch;
        this.pendingSearch = null;
        this.startSearch(next);
        return;
      }

      if (this.activeSearch) {
        this.emitUpdate(true);
      }
      return;
    }

    if (line.startsWith('info ') && this.activeSearch) {
      this.parseInfoLine(line);
    }
  }

  private parseInfoLine(line: string): void {
    if (!this.activeSearch) return;
    // Skip upperbound/lowerbound noise lines for cleaner display
    if (line.includes(' upperbound') || line.includes(' lowerbound')) return;
    if (!line.includes(' pv ')) return;

    const depthMatch = line.match(/\bdepth (\d+)/);
    const multiPvMatch = line.match(/\bmultipv (\d+)/);
    const nodesMatch = line.match(/\bnodes (\d+)/);
    const scoreCpMatch = line.match(/\bscore cp (-?\d+)/);
    const scoreMateMatch = line.match(/\bscore mate (-?\d+)/);
    const pvMatch = line.match(/\bpv (.+)$/);

    if (!depthMatch || !pvMatch || (!scoreCpMatch && !scoreMateMatch)) return;

    const depth = parseInt(depthMatch[1], 10);
    const multipv = multiPvMatch ? parseInt(multiPvMatch[1], 10) : 1;
    const nodes = nodesMatch ? parseInt(nodesMatch[1], 10) : undefined;
    const pvUci = pvMatch[1].trim().split(/\s+/).filter(Boolean);
    if (pvUci.length === 0) return;

    const turn: Side = this.activeSearch.fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const sign = turn === 'w' ? 1 : -1;

    let score: ScoreValue;
    if (scoreMateMatch) {
      const rawMate = parseInt(scoreMateMatch[1], 10);
      score = { type: 'mate', value: rawMate * sign };
    } else {
      const rawCp = parseInt(scoreCpMatch![1], 10);
      score = { type: 'cp', value: rawCp * sign };
    }

    const described = describeMove(this.activeSearch.fen, pvUci[0]);
    if (!described) return;

    const pvSan = convertPvToSan(this.activeSearch.fen, pvUci, 6);

    const engineLine: EngineLine = {
      multipv,
      depth,
      score,
      pvUci,
      pvSan: pvSan.length > 0 ? pvSan : [described.san],
      from: described.from,
      to: described.to,
      promotion: described.promotion,
      bestSan: described.san,
      explanation: described.explanation,
      nodes,
    };

    const prevLine = this.activeLines.get(multipv);
    // Only overwrite if newer or deeper
    if (!prevLine || depth >= prevLine.depth) {
      this.activeLines.set(multipv, engineLine);
    }

    if (depth > this.maxDepthSeen) {
      this.maxDepthSeen = depth;
    }

    // Throttle progressive UI emissions slightly to keep frame budget super crisp
    if (this.activeSearch.mode === 'main') {
      const now = performance.now();
      if (multipv === 1 || now - this.lastEmitTime > 90) {
        this.lastEmitTime = now;
        this.emitUpdate(false);
      }
    }
  }

  private emitUpdate(isDone: boolean): void {
    if (!this.activeSearch) return;
    const sorted = Array.from(this.activeLines.values())
      .sort((a, b) => a.multipv - b.multipv)
      .slice(0, this.activeSearch.multiPv);

    if (this.activeSearch.mode === 'threat') {
      if (isDone && this.onThreat && this.activeSearch.originFen) {
        const best = sorted[0];
        if (best) {
          const threatSide: Side = this.activeSearch.fen.split(' ')[1] === 'b' ? 'b' : 'w';
          this.onThreat({
            fen: this.activeSearch.originFen,
            depth: best.depth,
            pvUci: best.pvUci,
            score: best.score,
            threatSide,
          });
        } else {
          this.onThreat(null);
        }
      }
      return;
    }

    const payload: AnalysisUpdate = {
      fen: this.activeSearch.fen,
      depth: isDone ? Math.max(this.maxDepthSeen, sorted[0]?.depth ?? 0) : this.maxDepthSeen,
      targetDepth: this.activeSearch.depth,
      lines: sorted,
      isDone,
    };

    if (this.oneShotCallback) {
      const cb = this.oneShotCallback;
      if (isDone) {
        this.oneShotCallback = null;
      }
      cb(payload);
    } else {
      this.onUpdate(payload);
    }
  }

  private startSearch(job: PendingSearch): void {
    try {
      new Chess(job.fen);
    } catch {
      this.activeSearch = null;
      this.isSearching = false;
      return;
    }

    this.activeSearch = job;
    this.activeLines.clear();
    this.maxDepthSeen = 0;
    this.isSearching = true;
    this.lastEmitTime = 0;

    this.send(`setoption name MultiPV value ${job.multiPv}`);
    this.send(`position fen ${job.fen}`);
    this.send(`go depth ${job.depth}`);
  }

  public analyze(fen: string, depth: number, multiPv = 3): void {
    if (this.disposed) return;
    this.oneShotCallback = null;

    const job: PendingSearch = { fen, depth, multiPv, mode: 'main' };

    if (!this.isUciReady) {
      this.pendingSearch = job;
      return;
    }

    if (this.isSearching || this.waitingForReadyOk) {
      this.pendingSearch = job;
      if (!this.waitingForReadyOk) {
        this.waitingForReadyOk = true;
        this.send('stop');
        this.send('isready');
      }
      return;
    }

    this.startSearch(job);
  }

  public analyzeThreat(originFen: string, nullMoveFen: string, depth = 9): void {
    if (this.disposed || !this.isUciReady || this.isSearching || this.waitingForReadyOk) {
      return;
    }
    const job: PendingSearch = {
      fen: nullMoveFen,
      depth,
      multiPv: 1,
      mode: 'threat',
      originFen,
    };

    this.startSearch(job);
  }

  public analyzeWithCallback(
    fen: string,
    depth: number,
    multiPv: number,
    callback: UpdateCallback
  ): void {
    if (this.disposed) return;
    this.oneShotCallback = callback;

    const job: PendingSearch = { fen, depth, multiPv, mode: 'main' };
    if (!this.isUciReady) {
      this.pendingSearch = job;
      return;
    }

    if (this.isSearching || this.waitingForReadyOk) {
      this.pendingSearch = job;
      if (!this.waitingForReadyOk) {
        this.waitingForReadyOk = true;
        this.send('stop');
        this.send('isready');
      }
      return;
    }

    this.startSearch(job);
  }

  public stop(): void {
    this.pendingSearch = null;
    this.activeSearch = null;
    this.activeLines.clear();
    this.oneShotCallback = null;
    if (this.isSearching && !this.waitingForReadyOk) {
      this.waitingForReadyOk = true;
      this.send('stop');
      this.send('isready');
    }
  }

  public terminate(): void {
    this.disposed = true;
    this.oneShotCallback = null;
    this.onThreat = null;
    if (this.worker) {
      try {
        // Terminate directly without sending 'quit' to avoid Emscripten's uncaught ExitStatus throw
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
  }
}
