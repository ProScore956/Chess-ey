/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  FlipVertical2,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Header } from './components/Header';
import { SideSelection } from './components/SideSelection';
import { ChessBoard, type BoardArrow } from './components/ChessBoard';
import { EvalBar } from './components/EvalBar';
import { AnalysisPanel, type PanelTab } from './components/AnalysisPanel';
import { ChessPiece } from './components/ChessPieces';
import { ImportModal } from './components/ImportModal';
import { BoardEditorModal } from './components/BoardEditorModal';
import { SavedGamesModal } from './components/SavedGamesModal';
import { BotPickerModal } from './components/BotPickerModal';
import { BotBanner } from './components/BotBanner';
import { StockfishService } from './engine/stockfishEngine';
import { startGameReview, type ReviewHandle } from './engine/gameReviewer';
import { computeBotMove } from './engine/botPlayer';
import {
  pickBotLine,
  tierToBotEvent,
  type ChessBot,
} from './data/bots';
import {
  BOARD_THEMES,
  DEPTH_PRESETS,
  type AnalysisState,
  type AppMode,
  type BoardThemeId,
  type DepthPreset,
  type EngineLine,
  type HistoryEntry,
  type MoveClassification,
  type PendingPromotion,
  type PositionEval,
  type ReviewProgress,
  type SavedGame,
  type Side,
  type ThreatInfo,
} from './types/chess';
import {
  convertPvToSan,
  describeMove,
  getCapturedPieces,
  getGameOutcome,
  makeNullMoveFen,
  type ParsedImportResult,
} from './utils/chessHelpers';
import { classifyMove, computeAverageAccuracy } from './utils/moveClassifier';
import {
  deleteSavedGame,
  loadSavedGames,
  renameSavedGame,
  upsertSavedGame,
} from './utils/storage';
import { playChessSound } from './utils/sound';

const DEFAULT_START_FEN = new Chess().fen();

function createInitialHistory(startFen = DEFAULT_START_FEN): HistoryEntry[] {
  return [
    {
      fen: startFen,
      san: null,
      from: null,
      to: null,
      color: null,
      piece: null,
      moveNumber: 0,
    },
  ];
}

function PlayerStrip({
  color,
  isYou,
  opponentLabel,
  isTurn,
  isCheck,
  capturedPieces,
  materialLead,
}: {
  color: Side;
  isYou: boolean;
  opponentLabel?: string;
  isTurn: boolean;
  isCheck: boolean;
  capturedPieces: Exclude<PieceSymbol, 'k'>[];
  materialLead: number;
}) {
  const capturedColor: Side = color === 'w' ? 'b' : 'w';
  return (
    <div className="flex items-center justify-between gap-3 py-2 px-1 min-h-[36px]">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-4 h-4 rounded-sm border shrink-0 ${
            color === 'w'
              ? 'bg-[#FAF7F1] border-[#827B70]'
              : 'bg-[#23201C] border-[#12100E]'
          }`}
          aria-hidden="true"
        />
        <span className="text-sm font-semibold text-[var(--color-ink)] whitespace-nowrap">
          {color === 'w' ? 'White' : 'Black'}
        </span>
        <span className="text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
          {isYou ? 'You' : opponentLabel ?? 'Opponent'}
        </span>
        {isTurn && (
          <span className="text-xs font-medium text-[var(--color-accent)] whitespace-nowrap">
            · To move
          </span>
        )}
        {isCheck && (
          <span className="text-xs font-semibold text-[var(--color-danger)] whitespace-nowrap">
            · In check
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
        {capturedPieces.length > 0 && (
          <div className="flex items-center -space-x-1.5">
            {capturedPieces.slice(0, 12).map((piece, idx) => (
              <div key={`${piece}-${idx}`} className="w-5 h-5 shrink-0">
                <ChessPiece type={piece} color={capturedColor} />
              </div>
            ))}
          </div>
        )}
        {materialLead > 0 && (
          <span className="font-mono text-xs font-semibold text-[var(--color-ink-muted)] tabular-nums ml-1">
            +{materialLead}
          </span>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState<AppMode>('SIDE_SELECT');
  const [panelTab, setPanelTab] = useState<PanelTab>('analysis');
  const [playerSide, setPlayerSide] = useState<Side>('w');
  const [orientation, setOrientation] = useState<Side>('w');
  const [boardThemeId, setBoardThemeId] = useState<BoardThemeId>('walnut');
  const [depthPreset, setDepthPreset] = useState<DepthPreset>('balanced');
  const [showBestArrow, setShowBestArrow] = useState(true);
  const [showThreatArrow, setShowThreatArrow] = useState(true);
  const [hoverThreat, setHoverThreat] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hoveredLine, setHoveredLine] = useState<EngineLine | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);

  // Modals
  const [importOpen, setImportOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [botPickerOpen, setBotPickerOpen] = useState(false);

  // Bot mode state
  const [activeBot, setActiveBot] = useState<ChessBot | null>(null);
  const [botThinking, setBotThinking] = useState(false);
  const [botMessage, setBotMessage] = useState('');
  const [botAutoPaused, setBotAutoPaused] = useState(false);

  // Game & history state
  const [initialFen, setInitialFen] = useState(DEFAULT_START_FEN);
  const [history, setHistory] = useState<HistoryEntry[]>(() => createInitialHistory());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [gameTitle, setGameTitle] = useState<string | null>(null);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [savedGames, setSavedGames] = useState<SavedGame[]>(() => loadSavedGames());

  const [classifications, setClassifications] = useState<Record<number, MoveClassification>>({});
  const [reviewProgress, setReviewProgress] = useState<ReviewProgress>({
    running: false,
    completed: 0,
    total: 0,
  });

  const [analysis, setAnalysis] = useState<AnalysisState>({
    status: 'loading',
    depth: 0,
    targetDepth: DEPTH_PRESETS.balanced.depth,
    fen: DEFAULT_START_FEN,
    lines: [],
  });
  const [threat, setThreat] = useState<ThreatInfo | null>(null);

  const engineRef = useRef<StockfishService | null>(null);
  const reviewHandleRef = useRef<ReviewHandle | null>(null);
  const botAbortRef = useRef<AbortController | null>(null);
  const evalCacheRef = useRef<Map<string, PositionEval>>(new Map());
  const historyRef = useRef<HistoryEntry[]>(history);
  const classificationsRef = useRef<Record<number, MoveClassification>>(classifications);
  const currentFenRef = useRef<string>(DEFAULT_START_FEN);
  const activeBotRef = useRef<ChessBot | null>(null);
  const playerSideRef = useRef<Side>('w');
  const lastCommentedIdxRef = useRef<number>(0);

  historyRef.current = history;
  classificationsRef.current = classifications;
  activeBotRef.current = activeBot;
  playerSideRef.current = playerSide;

  const currentEntry = history[currentIndex] ?? history[0];
  const rawCurrentFen = currentEntry?.fen ?? DEFAULT_START_FEN;

  const { chess, currentFen } = useMemo(() => {
    try {
      const instance = new Chess(rawCurrentFen);
      return { chess: instance, currentFen: instance.fen() };
    } catch {
      const fallback = new Chess(DEFAULT_START_FEN);
      return { chess: fallback, currentFen: fallback.fen() };
    }
  }, [rawCurrentFen]);
  currentFenRef.current = currentFen;

  const turn = chess.turn();
  const outcome = useMemo(() => getGameOutcome(chess), [chess]);
  const isCheck = chess.isCheck();
  const captured = useMemo(() => getCapturedPieces(chess), [chess]);

  const lastMove = useMemo(() => {
    if (!currentEntry?.from || !currentEntry?.to) return null;
    return { from: currentEntry.from, to: currentEntry.to };
  }, [currentEntry]);

  const currentPgn = useMemo(() => {
    let temp: Chess;
    try {
      temp = new Chess(initialFen);
    } catch {
      temp = new Chess(DEFAULT_START_FEN);
    }
    for (let i = 1; i <= currentIndex; i++) {
      const san = history[i]?.san;
      if (san) {
        try {
          temp.move(san);
        } catch {
          break;
        }
      }
    }
    return temp.pgn();
  }, [history, currentIndex, initialFen]);

  const cacheEval = useCallback((posEval: PositionEval) => {
    const existing = evalCacheRef.current.get(posEval.fen);
    if (!existing || posEval.depth >= existing.depth) {
      evalCacheRef.current.set(posEval.fen, posEval);
    }
  }, []);

  const tryClassifyForFen = useCallback((updatedFen: string) => {
    const list = historyRef.current;
    const cache = evalCacheRef.current;
    const prevMap = classificationsRef.current;
    const updates: Record<number, MoveClassification> = {};

    for (let i = 1; i < list.length; i++) {
      const entry = list[i];
      const before = list[i - 1];
      if (!entry.san || !entry.from || !entry.to || !entry.color) continue;
      if (entry.fen !== updatedFen && before.fen !== updatedFen) continue;

      const evalBefore = cache.get(before.fen);
      const evalAfter = cache.get(entry.fen);
      if (!evalBefore || !evalAfter) continue;
      let afterOver = false;
      try {
        afterOver = new Chess(entry.fen).isGameOver();
      } catch {
        continue;
      }
      if (evalBefore.depth < 8 || (!afterOver && evalAfter.depth < 8)) continue;

      const cls = classifyMove({
        moveIndex: i,
        fenBefore: before.fen,
        fenAfter: entry.fen,
        from: entry.from,
        to: entry.to,
        san: entry.san,
        side: entry.color,
        evalBefore,
        evalAfter,
        prevClassification: updates[i - 1] ?? prevMap[i - 1] ?? null,
      });
      updates[i] = cls;
    }

    if (Object.keys(updates).length > 0) {
      setClassifications((prev) => ({ ...prev, ...updates }));

      // Let the active bot react to the player's latest brilliant/great/blunder/mistake/miss
      const bot = activeBotRef.current;
      const latestIdx = list.length - 1;
      const latestCls = updates[latestIdx];
      if (
        bot &&
        latestCls &&
        latestCls.side === playerSideRef.current &&
        latestIdx > lastCommentedIdxRef.current
      ) {
        const event = tierToBotEvent(latestCls.tier);
        if (event) {
          lastCommentedIdxRef.current = latestIdx;
          const line = pickBotLine(bot, event);
          if (line) setBotMessage(line);
        }
      }
    }
  }, []);

  const stopActiveReview = useCallback(() => {
    if (reviewHandleRef.current) {
      reviewHandleRef.current.cancel();
      reviewHandleRef.current = null;
    }
    setReviewProgress((prev) => (prev.running ? { ...prev, running: false } : prev));
  }, []);

  const stopBotThinking = useCallback(() => {
    if (botAbortRef.current) {
      botAbortRef.current.abort();
      botAbortRef.current = null;
    }
    setBotThinking(false);
  }, []);

  // Initialize Stockfish Web Worker once (handles main search + fast null-move threat search)
  useEffect(() => {
    const service = new StockfishService(
      (update) => {
        setAnalysis({
          status: update.isDone ? 'ready' : 'analyzing',
          depth: update.depth,
          targetDepth: update.targetDepth,
          fen: update.fen,
          lines: update.lines,
        });

        const topScore = update.lines[0]?.score;
        if (topScore && (update.isDone || update.depth >= 8)) {
          cacheEval({
            fen: update.fen,
            depth: update.depth,
            lines: update.lines,
            score: topScore,
          });
          tryClassifyForFen(update.fen);
        }

        // Right after main analysis completes, run a fast depth-9 null-move opponent threat search
        if (update.isDone && update.fen === currentFenRef.current) {
          const nullFen = makeNullMoveFen(update.fen);
          if (nullFen) {
            service.analyzeThreat(update.fen, nullFen, 9);
          } else {
            setThreat(null);
          }
        }
      },
      (message) => {
        setAnalysis((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: message,
        }));
      },
      (rawThreat) => {
        if (!rawThreat || rawThreat.fen !== currentFenRef.current) {
          setThreat(null);
          return;
        }
        const nullFen = makeNullMoveFen(rawThreat.fen);
        if (!nullFen || rawThreat.pvUci.length === 0) {
          setThreat(null);
          return;
        }
        const described = describeMove(nullFen, rawThreat.pvUci[0]);
        if (!described) {
          setThreat(null);
          return;
        }
        setThreat({
          fen: rawThreat.fen,
          from: described.from,
          to: described.to,
          promotion: described.promotion,
          san: described.san,
          explanation: described.explanation,
          score: rawThreat.score,
          pvSan: convertPvToSan(nullFen, rawThreat.pvUci, 4),
          threatSide: rawThreat.threatSide,
        });
      }
    );
    engineRef.current = service;

    return () => {
      reviewHandleRef.current?.cancel();
      reviewHandleRef.current = null;
      botAbortRef.current?.abort();
      botAbortRef.current = null;
      service.terminate();
      engineRef.current = null;
    };
  }, [cacheEval, tryClassifyForFen]);

  // Re-run Stockfish whenever position, depth preset, or active mode changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || mode !== 'ANALYZING') return;

    setThreat(null);
    setHoveredLine(null);

    if (outcome) {
      engine.stop();
      const terminalEval: PositionEval = {
        fen: currentFen,
        depth: 0,
        lines: [],
        score:
          outcome.type === 'checkmate'
            ? { type: 'mate', value: 0 }
            : { type: 'cp', value: 0 },
      };
      cacheEval(terminalEval);
      tryClassifyForFen(currentFen);
      setAnalysis({
        status: 'ready',
        depth: 0,
        targetDepth: DEPTH_PRESETS[depthPreset].depth,
        fen: currentFen,
        lines: [],
      });
      return;
    }

    const targetDepth = DEPTH_PRESETS[depthPreset].depth;
    setAnalysis({
      status: 'analyzing',
      depth: 0,
      targetDepth,
      fen: currentFen,
      lines: [],
    });
    engine.analyze(currentFen, targetDepth, 3);
  }, [currentFen, depthPreset, mode, outcome, cacheEval, tryClassifyForFen]);

  // Start full batch Game Review (depth 13) using Stockfish 19
  const launchReviewForHistory = useCallback(
    (targetHistory: HistoryEntry[]) => {
      if (targetHistory.length <= 1) return;
      stopActiveReview();
      setPanelTab('review');
      setIsSaved(false);
      setReviewProgress({
        running: true,
        completed: 0,
        total: targetHistory.length,
      });

      reviewHandleRef.current = startGameReview(targetHistory, evalCacheRef.current, {
        onProgress: (completed, total) => {
          setReviewProgress({ running: true, completed, total });
        },
        onEvalCached: (posEval) => {
          cacheEval(posEval);
        },
        onClassified: (cls) => {
          setClassifications((prev) => ({ ...prev, [cls.moveIndex]: cls }));
        },
        onComplete: () => {
          reviewHandleRef.current = null;
          setReviewProgress((prev) => ({ ...prev, running: false, completed: prev.total }));
        },
        onError: (message) => {
          reviewHandleRef.current = null;
          setReviewProgress((prev) => ({ ...prev, running: false, error: message }));
        },
      });
    },
    [stopActiveReview, cacheEval]
  );

  const handleStartReview = useCallback(() => {
    launchReviewForHistory(history);
  }, [history, launchReviewForHistory]);

  // Save current game & classifications to localStorage
  const handleSaveGame = useCallback(() => {
    if (history.length <= 1) return;
    const totalPlies = history.length - 1;
    const relevantClasses = Object.values(classifications).filter(
      (c) => c.moveIndex <= totalPlies
    );
    const whiteAcc = computeAverageAccuracy(relevantClasses, 'w');
    const blackAcc = computeAverageAccuracy(relevantClasses, 'b');

    let temp: Chess;
    try {
      temp = new Chess(initialFen);
    } catch {
      temp = new Chess(DEFAULT_START_FEN);
    }
    for (let i = 1; i < history.length; i++) {
      const san = history[i]?.san;
      if (san) {
        try {
          temp.move(san);
        } catch {
          break;
        }
      }
    }

    const id = activeGameId ?? `game-${Date.now()}`;
    const existing = savedGames.find((g) => g.id === id);
    const defaultTitle =
      gameTitle ||
      `Game · ${Math.ceil(totalPlies / 2)} ${Math.ceil(totalPlies / 2) === 1 ? 'move' : 'moves'}`;

    let finalOutcome = null;
    try {
      const finalBoard = new Chess(history[history.length - 1].fen);
      finalOutcome = getGameOutcome(finalBoard);
    } catch {
      finalOutcome = null;
    }

    const record: SavedGame = {
      id,
      title: existing?.title || defaultTitle,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      playerSide,
      initialFen,
      history,
      classifications,
      whiteAccuracy: whiteAcc,
      blackAccuracy: blackAcc,
      pgn: temp.pgn(),
      outcomeReason: finalOutcome?.reason,
    };

    const updated = upsertSavedGame(record);
    setSavedGames(updated);
    setActiveGameId(id);
    setGameTitle(record.title);
    setIsSaved(true);
  }, [history, classifications, initialFen, activeGameId, savedGames, gameTitle, playerSide]);

  const handleOpenSavedGame = useCallback(
    (game: SavedGame) => {
      try {
        new Chess(game.initialFen);
        for (const h of game.history) {
          new Chess(h.fen);
        }
      } catch {
        return;
      }
      stopActiveReview();
      stopBotThinking();
      setActiveBot(null);
      setBotMessage('');
      setBotAutoPaused(false);
      lastCommentedIdxRef.current = 0;
      setInitialFen(game.initialFen);
      setHistory(game.history);
      setCurrentIndex(Math.max(0, game.history.length - 1));
      setClassifications(game.classifications ?? {});
      setPlayerSide(game.playerSide);
      setOrientation(game.playerSide);
      setGameTitle(game.title);
      setActiveGameId(game.id);
      setIsSaved(true);
      setPendingPromotion(null);
      setHoveredLine(null);
      setThreat(null);
      setReviewProgress({ running: false, completed: 0, total: 0 });
      setPanelTab(Object.keys(game.classifications ?? {}).length > 0 ? 'review' : 'analysis');
      setMode('ANALYZING');
    },
    [stopActiveReview, stopBotThinking]
  );

  const handleRenameSavedGame = useCallback((id: string, title: string) => {
    setSavedGames(renameSavedGame(id, title));
    setGameTitle((prev) => (activeGameId === id ? title : prev));
  }, [activeGameId]);

  const handleDeleteSavedGame = useCallback(
    (id: string) => {
      setSavedGames(deleteSavedGame(id));
      if (activeGameId === id) {
        setActiveGameId(null);
        setIsSaved(false);
      }
    },
    [activeGameId]
  );

  const handleImport = useCallback(
    (result: ParsedImportResult, startReview: boolean) => {
      let validInitialFen: string;
      let turnSide: Side = 'w';
      try {
        const checked = new Chess(result.initialFen);
        validInitialFen = checked.fen();
        turnSide = checked.turn();
      } catch {
        return;
      }

      stopActiveReview();
      stopBotThinking();
      setActiveBot(null);
      setBotMessage('');
      setBotAutoPaused(false);
      lastCommentedIdxRef.current = 0;
      setInitialFen(validInitialFen);
      setHistory(result.history);
      const lastIdx = Math.max(0, result.history.length - 1);
      setCurrentIndex(lastIdx);
      setClassifications({});
      setActiveGameId(null);
      setIsSaved(false);
      setGameTitle(result.title);
      setPendingPromotion(null);
      setHoveredLine(null);
      setThreat(null);
      setReviewProgress({ running: false, completed: 0, total: 0 });

      if (result.kind === 'fen') {
        setPlayerSide(turnSide);
        setOrientation(turnSide);
        setPanelTab('analysis');
      } else {
        setOrientation(playerSide);
        setPanelTab(startReview ? 'review' : 'analysis');
      }

      setMode('ANALYZING');

      if (startReview && result.history.length > 1) {
        window.setTimeout(() => {
          launchReviewForHistory(result.history);
        }, 0);
      }
    },
    [stopActiveReview, stopBotThinking, playerSide, launchReviewForHistory]
  );

  const handleApplyEditorPosition = useCallback(
    (fen: string, nextOrientation: Side) => {
      let validFen: string;
      let sideToMove: Side;
      try {
        const checked = new Chess(fen);
        validFen = checked.fen();
        sideToMove = checked.turn();
      } catch {
        return;
      }

      stopActiveReview();
      stopBotThinking();
      setActiveBot(null);
      setBotMessage('');
      setBotAutoPaused(false);
      lastCommentedIdxRef.current = 0;
      setInitialFen(validFen);
      setHistory(createInitialHistory(validFen));
      setCurrentIndex(0);
      setClassifications({});
      setActiveGameId(null);
      setIsSaved(false);
      setGameTitle(`Custom position (${sideToMove === 'w' ? 'White' : 'Black'} to move)`);
      setPlayerSide(sideToMove);
      setOrientation(nextOrientation);
      setPendingPromotion(null);
      setHoveredLine(null);
      setThreat(null);
      setReviewProgress({ running: false, completed: 0, total: 0 });
      setPanelTab('analysis');
      setMode('ANALYZING');
    },
    [stopActiveReview, stopBotThinking]
  );

  // Safe move execution used by clicks, drags, promotion picker, bots, and "Play Best Move"
  const commitMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol, source: 'player' | 'bot' = 'player') => {
      const nextChess = new Chess(currentFen);
      const move = nextChess.move({ from, to, promotion });
      if (!move) return false;

      stopActiveReview();
      if (source === 'player') {
        setBotAutoPaused(false);
      }

      const nextIndex = currentIndex + 1;
      const nextEntry: HistoryEntry = {
        fen: nextChess.fen(),
        san: move.san,
        from: move.from,
        to: move.to,
        color: move.color,
        piece: move.piece,
        captured: move.captured,
        moveNumber: Math.floor(nextIndex / 2) + 1,
      };

      setHistory((prev) => [...prev.slice(0, currentIndex + 1), nextEntry]);
      setClassifications((prev) => {
        const next: Record<number, MoveClassification> = {};
        for (const [k, v] of Object.entries(prev)) {
          const idx = Number(k);
          if (idx <= currentIndex) next[idx] = v;
        }
        return next;
      });
      setIsSaved(false);
      setCurrentIndex(nextIndex);
      setPendingPromotion(null);
      setHoveredLine(null);

      // Bot personality commentary reacting to captures, checks, castles, and game end
      const bot = activeBotRef.current;
      if (bot) {
        if (nextChess.isCheckmate()) {
          setBotMessage(pickBotLine(bot, source === 'bot' ? 'botWin' : 'playerWin'));
        } else if (nextChess.isDraw() || nextChess.isStalemate()) {
          setBotMessage(pickBotLine(bot, 'draw'));
        } else if (source === 'player') {
          if (move.captured === 'q') {
            setBotMessage(pickBotLine(bot, 'playerCaptureQueen'));
          } else if (nextChess.isCheck()) {
            setBotMessage(pickBotLine(bot, 'playerCheck'));
          } else if (move.isCapture()) {
            setBotMessage(pickBotLine(bot, 'playerCapture'));
          } else if (move.isKingsideCastle() || move.isQueensideCastle()) {
            setBotMessage(pickBotLine(bot, 'playerCastle'));
          }
        } else {
          if (move.captured === 'q') {
            setBotMessage(pickBotLine(bot, 'botCaptureQueen'));
          } else if (nextChess.isCheck()) {
            setBotMessage(pickBotLine(bot, 'botCheck'));
          } else if (move.isCapture()) {
            setBotMessage(pickBotLine(bot, 'botCapture'));
          } else if (move.isKingsideCastle() || move.isQueensideCastle()) {
            setBotMessage(pickBotLine(bot, 'botCastle'));
          } else {
            setBotMessage(pickBotLine(bot, 'botMove'));
          }
        }
      }

      if (nextChess.isGameOver()) {
        playChessSound('gameOver', soundEnabled);
      } else if (nextChess.isCheck()) {
        playChessSound('check', soundEnabled);
      } else if (move.isKingsideCastle() || move.isQueensideCastle()) {
        playChessSound('castle', soundEnabled);
      } else if (move.isCapture()) {
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('move', soundEnabled);
      }

      return true;
    },
    [currentFen, currentIndex, soundEnabled, stopActiveReview]
  );

  // Automatic strength-calibrated Stockfish bot reply loop
  useEffect(() => {
    if (
      mode !== 'ANALYZING' ||
      !activeBot ||
      outcome ||
      botAutoPaused ||
      currentIndex !== history.length - 1 ||
      turn === playerSide
    ) {
      return;
    }

    stopBotThinking();
    const controller = new AbortController();
    botAbortRef.current = controller;
    setBotThinking(true);

    void computeBotMove(currentFen, activeBot, controller.signal).then((choice) => {
      if (controller.signal.aborted) return;
      botAbortRef.current = null;
      setBotThinking(false);
      if (choice) {
        commitMove(choice.from, choice.to, choice.promotion, 'bot');
      }
    });

    return () => {
      controller.abort();
    };
  }, [
    mode,
    activeBot,
    outcome,
    botAutoPaused,
    currentIndex,
    history.length,
    turn,
    playerSide,
    currentFen,
    stopBotThinking,
    commitMove,
  ]);

  const handleAttemptMove = useCallback(
    (from: Square, to: Square) => {
      if (activeBot && turn !== playerSide && currentIndex === history.length - 1) return;
      const piece = chess.get(from);
      if (!piece || piece.color !== turn) return;

      const isPromotionMove =
        piece.type === 'p' &&
        ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'));

      if (isPromotionMove) {
        const legalPromos = chess
          .moves({ square: from, verbose: true })
          .some((m) => m.to === to && Boolean(m.promotion));
        if (legalPromos) {
          setPendingPromotion({ from, to, color: piece.color });
          return;
        }
      }

      commitMove(from, to, undefined, 'player');
    },
    [activeBot, playerSide, currentIndex, history.length, chess, turn, commitMove]
  );

  const handleConfirmPromotion = useCallback(
    (piece: Exclude<PieceSymbol, 'k' | 'p'>) => {
      if (!pendingPromotion) return;
      commitMove(pendingPromotion.from, pendingPromotion.to, piece, 'player');
    },
    [pendingPromotion, commitMove]
  );

  const handlePlayLine = useCallback(
    (line: EngineLine) => {
      if (analysis.fen !== currentFen) return;
      commitMove(line.from, line.to, line.promotion, 'player');
    },
    [analysis.fen, currentFen, commitMove]
  );

  const resetBoardState = useCallback(
    (nextSide: Side, keepBot: ChessBot | null = null) => {
      stopActiveReview();
      stopBotThinking();
      lastCommentedIdxRef.current = 0;
      setInitialFen(DEFAULT_START_FEN);
      setPlayerSide(nextSide);
      setOrientation(nextSide);
      setHistory(createInitialHistory(DEFAULT_START_FEN));
      setCurrentIndex(0);
      setClassifications({});
      setGameTitle(keepBot ? `You vs ${keepBot.name} (${keepBot.elo})` : null);
      setActiveGameId(null);
      setIsSaved(false);
      setThreat(null);
      setBotAutoPaused(false);
      setReviewProgress({ running: false, completed: 0, total: 0 });
      setPendingPromotion(null);
      setHoveredLine(null);
      setPanelTab('analysis');
      setActiveBot(keepBot);
      if (keepBot) {
        setBotMessage(pickBotLine(keepBot, 'greeting'));
      } else {
        setBotMessage('');
      }
      setMode('ANALYZING');
    },
    [stopActiveReview, stopBotThinking]
  );

  const handleStartVsBot = useCallback(
    (bot: ChessBot, chosenSide: Side, showHints: boolean) => {
      setShowBestArrow(showHints);
      resetBoardState(chosenSide, bot);
    },
    [resetBoardState]
  );

  const handleExitBotMode = useCallback(() => {
    stopBotThinking();
    setActiveBot(null);
    setGameTitle(null);
    setBotMessage('');
    setBotAutoPaused(false);
  }, [stopBotThinking]);

  const handleStartAsSide = useCallback(
    (side: Side) => {
      resetBoardState(side, null);
    },
    [resetBoardState]
  );

  const handleNewGame = useCallback(() => {
    resetBoardState(playerSide, activeBot);
  }, [playerSide, activeBot, resetBoardState]);

  const handleSwitchSide = useCallback(() => {
    stopActiveReview();
    stopBotThinking();
    setPendingPromotion(null);
    setHoveredLine(null);
    setActiveBot(null);
    setMode('SIDE_SELECT');
  }, [stopActiveReview, stopBotThinking]);

  const handleFlipBoard = useCallback(() => {
    setOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
  }, []);

  const handleUndo = useCallback(() => {
    if (currentIndex <= 0) return;
    stopBotThinking();
    setPendingPromotion(null);
    setHoveredLine(null);
    // In bot mode, step back cleanly to the player's turn (usually 2 plies)
    if (activeBot && currentIndex >= 2 && turn === playerSide) {
      setCurrentIndex((prev) => Math.max(0, prev - 2));
      setBotAutoPaused(false);
    } else {
      setBotAutoPaused(true);
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex, activeBot, turn, playerSide, stopBotThinking]);

  const handleRedo = useCallback(() => {
    if (currentIndex >= history.length - 1) return;
    stopBotThinking();
    setBotAutoPaused(true);
    setPendingPromotion(null);
    setHoveredLine(null);
    setCurrentIndex((prev) => prev + 1);
  }, [currentIndex, history.length, stopBotThinking]);

  const handleJumpToHistory = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= history.length) return;
      stopBotThinking();
      setBotAutoPaused(true);
      setPendingPromotion(null);
      setHoveredLine(null);
      setCurrentIndex(idx);
    },
    [history.length, stopBotThinking]
  );

  // Subtle keyboard shortcuts during analysis (disabled when any modal is open)
  useEffect(() => {
    if (mode !== 'ANALYZING' || importOpen || editorOpen || savedOpen || botPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'f' || e.key === 'F') {
        handleFlipBoard();
      } else if (e.key === 'b' || e.key === 'B') {
        const isBotTurnNow =
          Boolean(activeBot) && turn !== playerSide && currentIndex === history.length - 1;
        const top = analysis.fen === currentFen ? analysis.lines[0] : null;
        if (top && !outcome && !isBotTurnNow) {
          handlePlayLine(top);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    importOpen,
    editorOpen,
    savedOpen,
    botPickerOpen,
    handleUndo,
    handleRedo,
    handleFlipBoard,
    analysis.fen,
    analysis.lines,
    currentFen,
    outcome,
    activeBot,
    turn,
    playerSide,
    currentIndex,
    history.length,
    handlePlayLine,
  ]);

  // Compute arrows strictly matching the current FEN so stale arrows NEVER flicker
  const freshAnalysis = analysis.fen === currentFen ? analysis : null;
  const freshThreat = threat && threat.fen === currentFen ? threat : null;
  const topLine = freshAnalysis?.lines[0] ?? null;

  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (outcome) return [];
    const list: BoardArrow[] = [];
    if (freshThreat && (showThreatArrow || hoverThreat)) {
      list.push({
        from: freshThreat.from,
        to: freshThreat.to,
        kind: 'threat',
      });
    }
    if (showBestArrow && topLine) {
      list.push({
        from: topLine.from,
        to: topLine.to,
        kind: 'best',
      });
    }
    if (
      hoveredLine &&
      (!topLine || hoveredLine.from !== topLine.from || hoveredLine.to !== topLine.to)
    ) {
      list.push({
        from: hoveredLine.from,
        to: hoveredLine.to,
        kind: 'preview',
      });
    }
    return list;
  }, [outcome, freshThreat, showThreatArrow, hoverThreat, showBestArrow, topLine, hoveredLine]);

  // Badge on destination square of the currently viewed move
  const currentMoveClass = currentIndex > 0 ? classifications[currentIndex] : undefined;
  const moveBadge =
    currentMoveClass && currentEntry.to
      ? { square: currentEntry.to, tier: currentMoveClass.tier }
      : null;

  const topStripSide: Side = orientation === 'w' ? 'b' : 'w';
  const bottomStripSide: Side = orientation;
  const theme = BOARD_THEMES[boardThemeId];

  const getStripProps = (side: Side) => ({
    color: side,
    isYou: side === playerSide,
    opponentLabel: activeBot ? activeBot.name : undefined,
    isTurn: !outcome && turn === side,
    isCheck: !outcome && isCheck && turn === side,
    capturedPieces: side === 'w' ? captured.capturedByWhite : captured.capturedByBlack,
    materialLead:
      side === 'w'
        ? Math.max(0, captured.materialDiff)
        : Math.max(0, -captured.materialDiff),
  });

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-canvas)] text-[var(--color-ink)]">
      <Header
        mode={mode}
        savedCount={savedGames.length}
        onGoHome={handleSwitchSide}
        onOpenBots={() => setBotPickerOpen(true)}
        onOpenImport={() => setImportOpen(true)}
        onOpenEditor={() => setEditorOpen(true)}
        onOpenSaved={() => setSavedOpen(true)}
        onNewGame={handleNewGame}
      />

      {mode === 'SIDE_SELECT' ? (
        <>
          <SideSelection
            selectedSide={playerSide}
            onSelectSide={setPlayerSide}
            onStart={handleStartAsSide}
            onOpenBots={() => setBotPickerOpen(true)}
          />
          {/* Mobile-friendly access links on opening screen */}
          <div className="md:hidden pb-10 flex flex-wrap items-center justify-center gap-5 text-sm text-[var(--color-ink-muted)]">
            <button
              type="button"
              onClick={() => setBotPickerOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Play Bot
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Import
            </button>
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Board Editor
            </button>
            <button
              type="button"
              onClick={() => setSavedOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Saved{savedGames.length > 0 ? ` (${savedGames.length})` : ''}
            </button>
          </div>
        </>
      ) : (
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-7">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_430px] gap-6 lg:gap-8 items-start">
            {/* Left Dominant Anchor: Board + Eval Bar + Player Strips + Compact Controls */}
            <section className="flex flex-col items-center w-full">
              <div className="w-full max-w-[630px]">
                {/* Illustrated Bot Opponent Banner */}
                {activeBot && (
                  <BotBanner
                    bot={activeBot}
                    message={botMessage}
                    isThinking={botThinking}
                    onSwitchBot={() => setBotPickerOpen(true)}
                    onExitBotMode={handleExitBotMode}
                  />
                )}

                {/* Top Player Strip */}
                <div className="pl-10 sm:pl-11">
                  <PlayerStrip {...getStripProps(topStripSide)} />
                </div>

                {/* Evaluation Bar + Interactive Chessboard */}
                <div className="flex items-stretch gap-3">
                  <EvalBar
                    score={freshAnalysis?.lines[0]?.score ?? currentMoveClass?.evalAfter ?? null}
                    outcome={outcome}
                    orientation={orientation}
                  />
                  <div className="flex-1 min-w-0">
                    <ChessBoard
                      chess={chess}
                      orientation={orientation}
                      theme={theme}
                      lastMove={lastMove}
                      arrows={boardArrows}
                      moveBadge={moveBadge}
                      pendingPromotion={pendingPromotion}
                      onAttemptMove={handleAttemptMove}
                      onConfirmPromotion={handleConfirmPromotion}
                      onCancelPromotion={() => setPendingPromotion(null)}
                      onSelectSound={() => playChessSound('select', soundEnabled)}
                      disabled={
                        Boolean(outcome) ||
                        (Boolean(activeBot) &&
                          turn !== playerSide &&
                          currentIndex === history.length - 1)
                      }
                    />
                  </div>
                </div>

                {/* Bottom Player Strip */}
                <div className="pl-10 sm:pl-11">
                  <PlayerStrip {...getStripProps(bottomStripSide)} />
                </div>

                {/* Compact Board Controls Toolbar */}
                <div className="mt-2 pl-10 sm:pl-11 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={currentIndex <= 0}
                      title="Undo move (Left arrow)"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md hover:bg-[var(--color-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRedo}
                      disabled={currentIndex >= history.length - 1}
                      title="Redo move (Right arrow)"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md hover:bg-[var(--color-surface-muted)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>Redo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleFlipBoard}
                      title="Flip board (F)"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md hover:bg-[var(--color-surface-muted)] transition-colors whitespace-nowrap shrink-0"
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Flip</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBestArrow((prev) => !prev)}
                      title="Toggle best-move arrow on board"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        showBestArrow
                          ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)] text-[var(--color-accent)]'
                          : 'bg-[var(--color-surface)] border-[var(--color-hairline)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {showBestArrow ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      <span className="hidden sm:inline">Arrow</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div
                      className="flex items-center gap-1.5 px-2 py-1 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md"
                      role="group"
                      aria-label="Board theme"
                    >
                      {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                        const t = BOARD_THEMES[id];
                        const active = boardThemeId === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setBoardThemeId(id)}
                            title={`${t.label} board`}
                            aria-label={`${t.label} board`}
                            className={`w-4 h-4 rounded-sm transition-transform ${
                              active
                                ? 'ring-2 ring-offset-1 ring-[var(--color-accent)] scale-105'
                                : 'opacity-75 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: t.swatch }}
                          />
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSoundEnabled((prev) => !prev)}
                      title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                      aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                      className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md transition-colors"
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-4 h-4" />
                      ) : (
                        <VolumeX className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleNewGame}
                      title="Reset board"
                      aria-label="Reset board"
                      className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-md transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Outcome Banner */}
                {outcome && (
                  <div className="mt-4 pl-10 sm:pl-11 flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg">
                    <span className="text-sm font-medium text-[var(--color-ink)]">
                      {outcome.reason}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleStartReview}
                        className="px-3.5 py-1.5 text-sm font-medium text-[var(--color-accent)] bg-[var(--color-accent-soft)] hover:bg-[rgba(15,107,80,0.16)] rounded-md transition-colors whitespace-nowrap"
                      >
                        Review Game
                      </button>
                      {activeBot && (
                        <button
                          type="button"
                          onClick={() => setBotPickerOpen(true)}
                          className="px-3.5 py-1.5 text-sm font-medium text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:bg-[var(--color-surface-muted)] rounded-md transition-colors whitespace-nowrap"
                        >
                          Switch Bot
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleNewGame}
                        className="px-4 py-1.5 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap"
                      >
                        {activeBot ? 'Rematch' : 'Play Again'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right Companion Panel: Analysis & Game Review */}
            <AnalysisPanel
              activeTab={panelTab}
              onChangeTab={setPanelTab}
              turn={turn}
              playerSide={playerSide}
              outcome={outcome}
              analysis={
                freshAnalysis ?? {
                  status: analysis.status === 'error' ? 'error' : 'analyzing',
                  depth: 0,
                  targetDepth: DEPTH_PRESETS[depthPreset].depth,
                  fen: currentFen,
                  lines: [],
                  errorMessage: analysis.errorMessage,
                }
              }
              threat={freshThreat}
              showThreatArrow={showThreatArrow}
              onToggleThreatArrow={() => setShowThreatArrow((prev) => !prev)}
              depthPreset={depthPreset}
              onChangeDepthPreset={setDepthPreset}
              onPlayLine={handlePlayLine}
              onHoverLine={setHoveredLine}
              onHoverThreat={setHoverThreat}
              history={history}
              currentIndex={currentIndex}
              onJumpToHistory={handleJumpToHistory}
              currentFen={currentFen}
              currentPgn={currentPgn}
              classifications={classifications}
              reviewProgress={reviewProgress}
              onStartReview={handleStartReview}
              onCancelReview={stopActiveReview}
              onSaveGame={handleSaveGame}
              isSaved={isSaved}
              gameTitle={gameTitle}
            />
          </div>

          {/* Mobile-only quick action link row */}
          <div className="mt-6 md:hidden flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-[var(--color-ink-muted)]">
            <button
              type="button"
              onClick={() => setBotPickerOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Play Bot
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Import
            </button>
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Board Editor
            </button>
            <button
              type="button"
              onClick={() => setSavedOpen(true)}
              className="hover:text-[var(--color-ink)]"
            >
              Saved{savedGames.length > 0 ? ` (${savedGames.length})` : ''}
            </button>
            {topLine && !outcome && (
              <button
                type="button"
                onClick={() => handlePlayLine(topLine)}
                className="inline-flex items-center gap-1 font-medium text-[var(--color-accent)]"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play {topLine.bestSan}</span>
              </button>
            )}
          </div>
        </main>
      )}

      {/* Modals */}
      <BotPickerModal
        open={botPickerOpen}
        initialBotId={activeBot?.id}
        onClose={() => setBotPickerOpen(false)}
        onStartVsBot={handleStartVsBot}
      />
      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
      />
      <BoardEditorModal
        open={editorOpen}
        initialFen={currentFen}
        theme={theme}
        onClose={() => setEditorOpen(false)}
        onApplyPosition={handleApplyEditorPosition}
      />
      <SavedGamesModal
        open={savedOpen}
        games={savedGames}
        activeGameId={activeGameId}
        onClose={() => setSavedOpen(false)}
        onOpenGame={handleOpenSavedGame}
        onRenameGame={handleRenameSavedGame}
        onDeleteGame={handleDeleteSavedGame}
      />
    </div>
  );
}
