import type { Color, PieceSymbol, Square } from 'chess.js';

export type Side = Color; // 'w' | 'b'

export type AppMode = 'SIDE_SELECT' | 'ANALYZING';

export type BoardThemeId = 'walnut' | 'sage' | 'slate';

export interface BoardTheme {
  id: BoardThemeId;
  label: string;
  lightSquare: string;
  darkSquare: string;
  lightCoord: string;
  darkCoord: string;
  lastMoveLight: string;
  lastMoveDark: string;
  selectedLight: string;
  selectedDark: string;
  frameColor: string;
  swatch: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  walnut: {
    id: 'walnut',
    label: 'Walnut',
    lightSquare: '#EDE0CA',
    darkSquare: '#A67C56',
    lightCoord: '#8A6340',
    darkCoord: '#F4ECDF',
    lastMoveLight: '#E5CD7F',
    lastMoveDark: '#BFA04A',
    selectedLight: '#BFD8C8',
    selectedDark: '#6A9A7F',
    frameColor: '#3E2F23',
    swatch: '#9B704A',
  },
  sage: {
    id: 'sage',
    label: 'Tournament',
    lightSquare: '#EAEBD8',
    darkSquare: '#6E8C65',
    lightCoord: '#56724E',
    darkCoord: '#F1F2E4',
    lastMoveLight: '#E5DF7E',
    lastMoveDark: '#A8B14B',
    selectedLight: '#B8D4CE',
    selectedDark: '#4D7D72',
    frameColor: '#2D3A2A',
    swatch: '#6E8C65',
  },
  slate: {
    id: 'slate',
    label: 'Slate',
    lightSquare: '#E4E7EC',
    darkSquare: '#6D7D94',
    lightCoord: '#536278',
    darkCoord: '#EEF1F5',
    lastMoveLight: '#E5D89B',
    lastMoveDark: '#9CA36D',
    selectedLight: '#B8D6CB',
    selectedDark: '#528070',
    frameColor: '#27303E',
    swatch: '#6D7D94',
  },
};

export type DepthPreset = 'fast' | 'balanced' | 'deep';

export const DEPTH_PRESETS: Record<
  DepthPreset,
  { id: DepthPreset; label: string; depth: number; description: string }
> = {
  fast: {
    id: 'fast',
    label: 'Fast',
    depth: 10,
    description: 'Quick reply (~0.2s)',
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    depth: 12,
    description: 'Fast live · Deeper review',
  },
  deep: {
    id: 'deep',
    label: 'Deep',
    depth: 18,
    description: 'Thorough search',
  },
};

export interface ScoreValue {
  /** Normalized to White's perspective: positive = White better, negative = Black better */
  type: 'cp' | 'mate';
  value: number;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  score: ScoreValue;
  /** UCI moves from engine (e.g. ["e2e4", "e7e5", ...]) */
  pvUci: string[];
  /** Human-readable SAN moves converted from pvUci */
  pvSan: string[];
  /** First move squares */
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  /** First move in SAN */
  bestSan: string;
  /** Plain English explanation of first move */
  explanation: string;
  nodes?: number;
}

export interface AnalysisState {
  status: 'idle' | 'loading' | 'analyzing' | 'ready' | 'error';
  depth: number;
  targetDepth: number;
  fen: string;
  lines: EngineLine[];
  errorMessage?: string;
}

export interface HistoryEntry {
  fen: string;
  san: string | null;
  from: Square | null;
  to: Square | null;
  color: Side | null;
  piece: PieceSymbol | null;
  captured?: PieceSymbol;
  moveNumber: number;
}

export interface PendingPromotion {
  from: Square;
  to: Square;
  color: Side;
}

export interface GameOutcome {
  type: 'checkmate' | 'stalemate' | 'draw';
  winner?: Side;
  reason: string;
}

export type MoveTier =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface TierMeta {
  id: MoveTier;
  label: string;
  symbol: string;
  color: string;
  softBg: string;
  textColor: string;
  order: number;
}

export const MOVE_TIER_META: Record<MoveTier, TierMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#1BADA6',
    softBg: 'rgba(27, 173, 166, 0.12)',
    textColor: '#0E7C77',
    order: 0,
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    color: '#5C8BB0',
    softBg: 'rgba(92, 139, 176, 0.14)',
    textColor: '#3C6485',
    order: 1,
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    color: '#5E9A39',
    softBg: 'rgba(94, 154, 57, 0.12)',
    textColor: '#457628',
    order: 2,
  },
  excellent: {
    id: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    color: '#73A64F',
    softBg: 'rgba(115, 166, 79, 0.12)',
    textColor: '#4E7633',
    order: 3,
  },
  good: {
    id: 'good',
    label: 'Good',
    symbol: '·',
    color: '#8DA374',
    softBg: 'rgba(141, 163, 116, 0.14)',
    textColor: '#586944',
    order: 4,
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#D9A01C',
    softBg: 'rgba(217, 160, 28, 0.14)',
    textColor: '#966D0D',
    order: 5,
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#D97B24',
    softBg: 'rgba(217, 123, 36, 0.14)',
    textColor: '#A35813',
    order: 6,
  },
  miss: {
    id: 'miss',
    label: 'Miss',
    symbol: '×',
    color: '#C7453A',
    softBg: 'rgba(199, 69, 58, 0.13)',
    textColor: '#9B2F26',
    order: 7,
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#B32D2B',
    softBg: 'rgba(179, 45, 43, 0.14)',
    textColor: '#8E1F1D',
    order: 8,
  },
};

export const TIER_ORDER: MoveTier[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export interface PositionEval {
  fen: string;
  depth: number;
  lines: EngineLine[];
  score: ScoreValue; // normalized to White's perspective
}

export interface MoveClassification {
  moveIndex: number; // index in history array (>= 1)
  side: Side;
  san: string;
  tier: MoveTier;
  winProbBefore: number; // 0..1 from mover perspective
  winProbAfter: number; // 0..1 from mover perspective
  winLoss: number; // >= 0
  cpLoss: number; // centipawns lost (clamped >= 0)
  accuracy: number; // 0..100 for this single move
  evalAfter: ScoreValue; // normalized to White perspective
  bestSan: string | null;
  bestExplanation: string | null;
  reason: string;
}

export interface ReviewProgress {
  running: boolean;
  completed: number;
  total: number;
  error?: string;
}

export interface ThreatInfo {
  fen: string;
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  san: string;
  explanation: string;
  score: ScoreValue; // normalized to White's perspective
  pvSan: string[];
  /** Side making the threat (opposite of side to move) */
  threatSide: Side;
}

export interface SavedGame {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  playerSide: Side;
  initialFen: string;
  history: HistoryEntry[];
  classifications: Record<number, MoveClassification>;
  whiteAccuracy: number | null;
  blackAccuracy: number | null;
  pgn: string;
  outcomeReason?: string;
}


