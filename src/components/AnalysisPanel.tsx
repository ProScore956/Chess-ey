import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Play,
  Square as StopIcon,
} from 'lucide-react';
import {
  DEPTH_PRESETS,
  MOVE_TIER_META,
  TIER_ORDER,
  type AnalysisState,
  type DepthPreset,
  type EngineLine,
  type GameOutcome,
  type HistoryEntry,
  type MoveClassification,
  type MoveTier,
  type ReviewProgress,
  type Side,
  type ThreatInfo,
} from '../types/chess';
import {
  formatScore,
  formatScoreDetailed,
  getAdvantageSummary,
} from '../utils/chessHelpers';
import { computeAverageAccuracy } from '../utils/moveClassifier';
import { MoveTierBadge } from './MoveTierBadge';
import { EvalGraph } from './EvalGraph';

export type PanelTab = 'analysis' | 'review';

interface AnalysisPanelProps {
  activeTab: PanelTab;
  onChangeTab: (tab: PanelTab) => void;
  turn: Side;
  playerSide: Side;
  outcome: GameOutcome | null;
  analysis: AnalysisState;
  threat: ThreatInfo | null;
  showThreatArrow: boolean;
  onToggleThreatArrow: () => void;
  depthPreset: DepthPreset;
  onChangeDepthPreset: (preset: DepthPreset) => void;
  onPlayLine: (line: EngineLine) => void;
  onHoverLine: (line: EngineLine | null) => void;
  onHoverThreat: (active: boolean) => void;
  history: HistoryEntry[];
  currentIndex: number;
  onJumpToHistory: (index: number) => void;
  currentFen: string;
  currentPgn: string;
  classifications: Record<number, MoveClassification>;
  reviewProgress: ReviewProgress;
  onStartReview: () => void;
  onCancelReview: () => void;
  onSaveGame: () => void;
  isSaved: boolean;
  gameTitle: string | null;
}

export function AnalysisPanel({
  activeTab,
  onChangeTab,
  turn,
  playerSide,
  outcome,
  analysis,
  threat,
  showThreatArrow,
  onToggleThreatArrow,
  depthPreset,
  onChangeDepthPreset,
  onPlayLine,
  onHoverLine,
  onHoverThreat,
  history,
  currentIndex,
  onJumpToHistory,
  currentFen,
  currentPgn,
  classifications,
  reviewProgress,
  onStartReview,
  onCancelReview,
  onSaveGame,
  isSaved,
  gameTitle,
}: AnalysisPanelProps) {
  const [copiedType, setCopiedType] = useState<'fen' | 'pgn' | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const topLine = analysis.lines[0] ?? null;
  const isYourTurn = turn === playerSide;
  const turnLabel = turn === 'w' ? 'White' : 'Black';
  const currentMoveClass = currentIndex > 0 ? classifications[currentIndex] ?? null : null;
  const totalMovesPlayed = history.length - 1;
  const isErrorMove =
    currentMoveClass !== null &&
    (currentMoveClass.tier === 'inaccuracy' ||
      currentMoveClass.tier === 'mistake' ||
      currentMoveClass.tier === 'miss' ||
      currentMoveClass.tier === 'blunder');

  useEffect(() => {
    if (activeTab === 'analysis' && activeMoveRef.current) {
      activeMoveRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentIndex, activeTab]);

  const handleCopy = async (kind: 'fen' | 'pgn') => {
    const text = kind === 'fen' ? currentFen : currentPgn;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1600);
    } catch {
      // Clipboard API fallback ignored silently
    }
  };

  // Group history moves into pairs
  const movePairs: {
    num: number;
    whiteIdx: number;
    white: HistoryEntry;
    blackIdx?: number;
    black?: HistoryEntry;
  }[] = [];

  for (let i = 1; i < history.length; i += 2) {
    movePairs.push({
      num: Math.floor((i + 1) / 2),
      whiteIdx: i,
      white: history[i],
      blackIdx: history[i + 1] ? i + 1 : undefined,
      black: history[i + 1],
    });
  }

  const progressPct =
    analysis.targetDepth > 0
      ? Math.min(100, Math.round((analysis.depth / analysis.targetDepth) * 100))
      : 0;

  const reviewPct =
    reviewProgress.total > 0
      ? Math.min(100, Math.round((reviewProgress.completed / reviewProgress.total) * 100))
      : 0;

  const allClassifications = useMemo(
    () =>
      Object.values(classifications)
        .filter((c) => c.moveIndex <= totalMovesPlayed)
        .sort((a, b) => a.moveIndex - b.moveIndex),
    [classifications, totalMovesPlayed]
  );

  const whiteAccuracy = useMemo(
    () => computeAverageAccuracy(allClassifications, 'w'),
    [allClassifications]
  );
  const blackAccuracy = useMemo(
    () => computeAverageAccuracy(allClassifications, 'b'),
    [allClassifications]
  );

  const tierCounts = useMemo(() => {
    const counts: Record<MoveTier, { w: number; b: number }> = {
      brilliant: { w: 0, b: 0 },
      great: { w: 0, b: 0 },
      best: { w: 0, b: 0 },
      excellent: { w: 0, b: 0 },
      good: { w: 0, b: 0 },
      inaccuracy: { w: 0, b: 0 },
      mistake: { w: 0, b: 0 },
      miss: { w: 0, b: 0 },
      blunder: { w: 0, b: 0 },
    };
    for (const cls of allClassifications) {
      counts[cls.tier][cls.side] += 1;
    }
    return counts;
  }, [allClassifications]);

  const keyMoments = useMemo(
    () =>
      allClassifications.filter(
        (c) =>
          c.tier === 'brilliant' ||
          c.tier === 'great' ||
          c.tier === 'blunder' ||
          c.tier === 'miss' ||
          c.tier === 'mistake'
      ),
    [allClassifications]
  );

  return (
    <aside className="flex flex-col bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg overflow-hidden shadow-[0_6px_24px_rgba(28,26,23,0.05)]">
      {/* Segmented Panel Tab Header */}
      <div className="px-4 py-2.5 border-b border-[var(--color-hairline)] flex items-center justify-between gap-2">
        <div
          className="inline-flex items-center p-1 bg-[var(--color-surface-muted)] rounded-md gap-0.5"
          role="tablist"
          aria-label="Panel view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'analysis'}
            onClick={() => onChangeTab('analysis')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'analysis'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Analysis
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'review'}
            onClick={() => onChangeTab('review')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'review'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Game Review
          </button>
        </div>

        {totalMovesPlayed > 0 &&
          (reviewProgress.running ? (
            <button
              type="button"
              onClick={onCancelReview}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--color-danger)] hover:bg-[var(--color-surface-muted)] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <StopIcon className="w-3 h-3 fill-current" />
              <span>Stop ({reviewPct}%)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartReview}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Review Game</span>
            </button>
          ))}
      </div>

      {gameTitle && (
        <div className="px-5 sm:px-6 py-1.5 bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] text-xs text-[var(--color-ink-muted)] truncate">
          {gameTitle}
        </div>
      )}

      {activeTab === 'analysis' ? (
        <>
          {/* Current Move Tier Verdict + Refutation hint */}
          {currentMoveClass && (
            <section
              className="px-5 sm:px-6 py-3.5 border-b border-[var(--color-hairline)] flex items-start gap-3"
              style={{ backgroundColor: MOVE_TIER_META[currentMoveClass.tier].softBg }}
            >
              <MoveTierBadge
                tier={currentMoveClass.tier}
                size="lg"
                className="mt-0.5 ring-2 ring-white/80"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-sm font-semibold text-[var(--color-ink)]">
                    <span className="font-mono">{currentMoveClass.san}</span>{' '}
                    <span style={{ color: MOVE_TIER_META[currentMoveClass.tier].textColor }}>
                      is {MOVE_TIER_META[currentMoveClass.tier].label.toLowerCase()}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-[var(--color-ink-muted)] tabular-nums shrink-0">
                    {Math.round(currentMoveClass.accuracy)}%
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-muted)] leading-snug">
                  {currentMoveClass.reason}
                  {currentMoveClass.bestSan &&
                    currentMoveClass.bestSan !== currentMoveClass.san &&
                    currentMoveClass.tier !== 'brilliant' &&
                    currentMoveClass.tier !== 'great' &&
                    currentMoveClass.tier !== 'best' && (
                      <>
                        {' · '}Best was{' '}
                        <span className="font-mono font-semibold text-[var(--color-ink)]">
                          {currentMoveClass.bestSan}
                        </span>
                      </>
                    )}
                </p>
                {isErrorMove && topLine && topLine.pvSan.length > 0 && !outcome && (
                  <p className="mt-1.5 text-xs text-[var(--color-ink)] font-mono truncate">
                    <span className="font-sans font-medium text-[var(--color-danger)]">
                      Refutation:{' '}
                    </span>
                    {topLine.pvSan.slice(0, 4).join(' ')}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* 1. Primary Best Move Readout */}
          <section className="p-5 sm:p-6 border-b border-[var(--color-hairline)]">
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)] mb-3">
              <span>
                {outcome
                  ? 'Game finished'
                  : `Best move for ${turnLabel} (${isYourTurn ? 'You' : 'Opponent'})`}
              </span>
              {!outcome && (
                <span className="font-mono tabular-nums text-[var(--color-ink-subtle)]">
                  {analysis.status === 'loading'
                    ? 'Loading engine'
                    : analysis.status === 'error'
                      ? 'Engine error'
                      : `Depth ${analysis.depth}/${analysis.targetDepth}`}
                </span>
              )}
            </div>

            {outcome ? (
              <div className="space-y-1.5 py-1">
                <div className="font-display text-2xl font-semibold text-[var(--color-ink)]">
                  {outcome.reason}
                </div>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  Open Game Review to inspect every blunder, brilliant, and accuracy score.
                </p>
              </div>
            ) : analysis.status === 'error' ? (
              <div className="space-y-1.5 py-1">
                <div className="text-base font-semibold text-[var(--color-danger)]">
                  {analysis.errorMessage || 'Engine could not start'}
                </div>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  You can still move pieces on the board normally.
                </p>
              </div>
            ) : topLine ? (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-display text-4xl font-semibold tracking-tight text-[var(--color-ink)] leading-none tabular-nums">
                      {topLine.bestSan}
                    </div>
                    <p className="mt-2 text-sm text-[var(--color-ink-muted)] leading-snug">
                      {topLine.explanation}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono text-2xl font-semibold tabular-nums leading-none ${
                        topLine.score.type === 'mate'
                          ? 'text-[var(--color-warn)]'
                          : topLine.score.value >= 50
                            ? 'text-[var(--color-accent)]'
                            : topLine.score.value <= -50
                              ? 'text-[var(--color-ink)]'
                              : 'text-[var(--color-ink-muted)]'
                      }`}
                    >
                      {formatScore(topLine.score)}
                    </div>
                    <div className="mt-1.5 text-xs text-[var(--color-ink-subtle)] whitespace-nowrap">
                      {formatScoreDetailed(topLine.score)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[var(--color-ink-muted)] truncate">
                    {getAdvantageSummary(topLine.score)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPlayLine(topLine)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play {topLine.bestSan}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-3 space-y-2">
                <div className="font-display text-2xl font-medium text-[var(--color-ink-subtle)]">
                  Calculating best move...
                </div>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  Stockfish 19 is evaluating this position.
                </p>
              </div>
            )}

            {!outcome && analysis.status === 'analyzing' && (
              <div className="mt-4 h-1 w-full bg-[var(--color-surface-muted)] rounded-full overflow-hidden">
                <div
                  className="h-full w-full bg-[var(--color-accent)] transition-transform duration-200 ease-out origin-left"
                  style={{ transform: `scaleX(${Math.max(0.08, progressPct / 100)})` }}
                />
              </div>
            )}
          </section>

          {/* Opponent Threat (real null-move Stockfish detection) */}
          {!outcome && threat && (
            <section
              className="px-5 sm:px-6 py-3 border-b border-[var(--color-hairline)] flex items-center justify-between gap-3"
              onMouseEnter={() => onHoverThreat(true)}
              onMouseLeave={() => onHoverThreat(false)}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[var(--color-danger)] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--color-ink)]">
                    Opponent threat:{' '}
                    <span className="font-mono font-semibold text-[var(--color-danger)]">
                      {threat.san}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--color-ink-muted)] truncate">
                    {threat.explanation}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleThreatArrow}
                className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  showThreatArrow
                    ? 'bg-[rgba(185,28,28,0.08)] border-[rgba(185,28,28,0.35)] text-[var(--color-danger)]'
                    : 'bg-[var(--color-canvas)] border-[var(--color-hairline)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {showThreatArrow ? 'Hide arrow' : 'Show arrow'}
              </button>
            </section>
          )}

          {/* 2. Top 3 Candidate Lines */}
          {!outcome && analysis.lines.length > 0 && (
            <section className="px-5 sm:px-6 py-3.5 border-b border-[var(--color-hairline)]">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-semibold text-[var(--color-ink-muted)]">
                  Top engine lines
                </h2>
                <span className="text-xs text-[var(--color-ink-subtle)]">Hover to preview</span>
              </div>
              <div className="divide-y divide-[var(--color-hairline)]">
                {analysis.lines.map((line) => (
                  <button
                    key={`${line.multipv}-${line.bestSan}`}
                    type="button"
                    onMouseEnter={() => onHoverLine(line)}
                    onMouseLeave={() => onHoverLine(null)}
                    onFocus={() => onHoverLine(line)}
                    onBlur={() => onHoverLine(null)}
                    onClick={() => onPlayLine(line)}
                    className="w-full py-2 flex items-baseline gap-3 text-left hover:bg-[var(--color-canvas)] -mx-2 px-2 rounded transition-colors"
                  >
                    <span className="font-mono text-xs font-semibold tabular-nums w-11 shrink-0 text-[var(--color-ink)]">
                      {formatScore(line.score)}
                    </span>
                    <span className="font-mono text-sm font-semibold text-[var(--color-accent)] shrink-0">
                      {line.pvSan[0]}
                    </span>
                    <span className="font-mono text-xs text-[var(--color-ink-muted)] truncate">
                      {line.pvSan.slice(1).join(' ')}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 3. Depth Preset Segmented Control */}
          <section className="px-5 sm:px-6 py-3 border-b border-[var(--color-hairline)] flex items-center justify-between gap-4">
            <span className="text-xs font-semibold text-[var(--color-ink-muted)] whitespace-nowrap">
              Search depth
            </span>
            <div
              className="inline-flex items-center p-1 bg-[var(--color-surface-muted)] rounded-md gap-0.5"
              role="group"
              aria-label="Search depth"
            >
              {(Object.keys(DEPTH_PRESETS) as DepthPreset[]).map((key) => {
                const preset = DEPTH_PRESETS[key];
                const active = depthPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onChangeDepthPreset(key)}
                    title={preset.description}
                    className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Scrollable Move History with inline tier badges */}
          <section className="flex-1 flex flex-col min-h-[160px] max-h-[260px]">
            <div className="px-5 sm:px-6 py-2.5 flex items-center justify-between border-b border-[var(--color-hairline)]">
              <h2 className="text-xs font-semibold text-[var(--color-ink-muted)]">Move history</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleCopy('fen')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors whitespace-nowrap"
                >
                  {copiedType === 'fen' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedType === 'fen' ? 'Copied' : 'FEN'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('pgn')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors whitespace-nowrap"
                >
                  {copiedType === 'pgn' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedType === 'pgn' ? 'Copied' : 'PGN'}</span>
                </button>
                {totalMovesPlayed > 0 && (
                  <button
                    type="button"
                    onClick={onSaveGame}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] transition-colors whitespace-nowrap"
                  >
                    {isSaved ? (
                      <BookmarkCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" />
                    )}
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto history-scroll px-5 sm:px-6 py-2">
              {movePairs.length === 0 ? (
                <p className="py-6 text-sm text-[var(--color-ink-subtle)] text-center">
                  Make a move on the board to begin recording the game.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {movePairs.map((pair) => {
                    const whiteCls = classifications[pair.whiteIdx];
                    const blackCls =
                      pair.blackIdx !== undefined ? classifications[pair.blackIdx] : undefined;

                    return (
                      <div
                        key={pair.num}
                        className="grid grid-cols-[2.1rem_1fr_1fr] items-center text-sm gap-1"
                      >
                        <span className="font-mono text-xs text-[var(--color-ink-subtle)] tabular-nums">
                          {pair.num}.
                        </span>
                        <button
                          ref={currentIndex === pair.whiteIdx ? activeMoveRef : null}
                          type="button"
                          onClick={() => onJumpToHistory(pair.whiteIdx)}
                          className={`flex items-center justify-between gap-1.5 text-left px-2 py-1 rounded font-mono text-sm tabular-nums transition-colors ${
                            currentIndex === pair.whiteIdx
                              ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold'
                              : 'text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                          }`}
                        >
                          <span className="truncate">{pair.white.san}</span>
                          {whiteCls && <MoveTierBadge tier={whiteCls.tier} size="xs" />}
                        </button>
                        {pair.black && pair.blackIdx !== undefined ? (
                          <button
                            ref={currentIndex === pair.blackIdx ? activeMoveRef : null}
                            type="button"
                            onClick={() => onJumpToHistory(pair.blackIdx!)}
                            className={`flex items-center justify-between gap-1.5 text-left px-2 py-1 rounded font-mono text-sm tabular-nums transition-colors ${
                              currentIndex === pair.blackIdx
                                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold'
                                : 'text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                            }`}
                          >
                            <span className="truncate">{pair.black.san}</span>
                            {blackCls && <MoveTierBadge tier={blackCls.tier} size="xs" />}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </>
      ) : (
        /* Game Review Tab */
        <div className="flex-1 flex flex-col divide-y divide-[var(--color-hairline)] overflow-y-auto history-scroll max-h-[680px]">
          {reviewProgress.running && (
            <section className="px-5 sm:px-6 py-3.5 space-y-2 bg-[var(--color-canvas)]">
              <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
                <span>Deep review (Stockfish 19 · depth 13)...</span>
                <span className="font-mono tabular-nums">
                  {reviewProgress.completed}/{reviewProgress.total}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[var(--color-surface-muted)] rounded-full overflow-hidden">
                <div
                  className="h-full w-full bg-[var(--color-accent)] transition-transform duration-200 ease-out origin-left"
                  style={{ transform: `scaleX(${Math.max(0.05, reviewPct / 100)})` }}
                />
              </div>
            </section>
          )}

          {reviewProgress.error && (
            <section className="px-5 sm:px-6 py-3 text-xs text-[var(--color-danger)]">
              {reviewProgress.error}
            </section>
          )}

          {/* White & Black Accuracy Scores */}
          <section className="px-5 sm:px-6 py-5 space-y-4">
            <div className="grid grid-cols-2 divide-x divide-[var(--color-hairline)]">
              <div className="pr-4">
                <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                  <span className="w-3 h-3 rounded-xs bg-[#FAF7F1] border border-[#827B70]" />
                  <span>White {playerSide === 'w' ? '(You)' : ''}</span>
                </div>
                <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--color-ink)]">
                  {whiteAccuracy !== null ? `${whiteAccuracy.toFixed(1)}%` : '—'}
                </div>
                <div className="mt-0.5 text-xs text-[var(--color-ink-subtle)]">Accuracy</div>
              </div>
              <div className="pl-5">
                <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                  <span className="w-3 h-3 rounded-xs bg-[#23201C] border border-[#12100E]" />
                  <span>Black {playerSide === 'b' ? '(You)' : ''}</span>
                </div>
                <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--color-ink)]">
                  {blackAccuracy !== null ? `${blackAccuracy.toFixed(1)}%` : '—'}
                </div>
                <div className="mt-0.5 text-xs text-[var(--color-ink-subtle)]">Accuracy</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {totalMovesPlayed > 0 &&
                allClassifications.length < totalMovesPlayed &&
                !reviewProgress.running && (
                  <button
                    type="button"
                    onClick={onStartReview}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-md transition-colors whitespace-nowrap"
                  >
                    <BarChart3 className="w-4 h-4" />
                    <span>Review {totalMovesPlayed} moves</span>
                  </button>
                )}
              {totalMovesPlayed > 0 && (
                <button
                  type="button"
                  onClick={onSaveGame}
                  className={`${
                    allClassifications.length < totalMovesPlayed && !reviewProgress.running
                      ? 'shrink-0'
                      : 'w-full'
                  } inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md border transition-colors whitespace-nowrap ${
                    isSaved
                      ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)] text-[var(--color-accent)]'
                      : 'bg-[var(--color-canvas)] border-[var(--color-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="w-4 h-4" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                  <span>{isSaved ? 'Saved locally' : 'Save Game'}</span>
                </button>
              )}
            </div>
          </section>

          {/* Interactive Evaluation Graph */}
          <section className="px-5 sm:px-6 py-4">
            <EvalGraph
              history={history}
              classifications={classifications}
              currentIndex={currentIndex}
              onJumpToHistory={onJumpToHistory}
            />
          </section>

          {/* Tier Count Breakdown Table */}
          <section className="px-5 sm:px-6 py-4">
            <div className="grid grid-cols-[1fr_3.5rem_3.5rem] items-center pb-2 text-xs font-semibold text-[var(--color-ink-subtle)]">
              <span>Move tier</span>
              <span className="text-right">White</span>
              <span className="text-right">Black</span>
            </div>
            <div className="divide-y divide-[var(--color-hairline)]">
              {TIER_ORDER.map((tierId) => {
                const meta = MOVE_TIER_META[tierId];
                const counts = tierCounts[tierId];
                const hasAny = counts.w > 0 || counts.b > 0;
                return (
                  <div
                    key={tierId}
                    className={`grid grid-cols-[1fr_3.5rem_3.5rem] items-center py-2 text-sm ${
                      hasAny ? 'opacity-100' : 'opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <MoveTierBadge tier={tierId} size="sm" />
                      <span
                        className="font-medium text-[var(--color-ink)]"
                        style={hasAny ? { color: meta.textColor } : undefined}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-right text-[var(--color-ink)]">
                      {counts.w}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-right text-[var(--color-ink)]">
                      {counts.b}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Key Moments Jump List */}
          {keyMoments.length > 0 && (
            <section className="px-5 sm:px-6 py-4 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--color-ink-muted)]">Key moments</h3>
              <div className="divide-y divide-[var(--color-hairline)]">
                {keyMoments.map((m) => {
                  const meta = MOVE_TIER_META[m.tier];
                  const moveNum = Math.ceil(m.moveIndex / 2);
                  return (
                    <button
                      key={m.moveIndex}
                      type="button"
                      onClick={() => onJumpToHistory(m.moveIndex)}
                      className={`w-full py-2 px-2 -mx-2 flex items-center justify-between gap-2 text-left rounded transition-colors ${
                        currentIndex === m.moveIndex
                          ? 'bg-[var(--color-accent-soft)]'
                          : 'hover:bg-[var(--color-canvas)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MoveTierBadge tier={m.tier} size="sm" />
                        <span className="font-mono text-xs text-[var(--color-ink-subtle)] tabular-nums shrink-0">
                          {moveNum}.{m.side === 'b' ? '..' : ''}
                        </span>
                        <span className="font-mono text-sm font-semibold text-[var(--color-ink)] shrink-0">
                          {m.san}
                        </span>
                        <span className="text-xs truncate" style={{ color: meta.textColor }}>
                          {meta.label}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-[var(--color-ink-muted)] tabular-nums shrink-0">
                        {formatScore(m.evalAfter)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </aside>
  );
}
