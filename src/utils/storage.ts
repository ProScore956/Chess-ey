import { Chess } from 'chess.js';
import type { SavedGame } from '../types/chess';

const STORAGE_KEY = 'best-move-chess:saved-games:v1';

function isValidFen(fen: unknown): fen is string {
  if (typeof fen !== 'string' || !fen.trim()) return false;
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

export function loadSavedGames(): SavedGame[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (g): g is SavedGame =>
          g &&
          typeof g.id === 'string' &&
          typeof g.title === 'string' &&
          Array.isArray(g.history) &&
          g.history.length > 0 &&
          isValidFen(g.initialFen) &&
          g.history.every((h: { fen?: unknown }) => isValidFen(h?.fen))
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function persistGames(games: SavedGame[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function upsertSavedGame(game: SavedGame): SavedGame[] {
  const existing = loadSavedGames();
  const idx = existing.findIndex((g) => g.id === game.id);
  const next =
    idx >= 0
      ? existing.map((g, i) => (i === idx ? game : g))
      : [game, ...existing];
  const sorted = next.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50);
  persistGames(sorted);
  return sorted;
}

export function renameSavedGame(id: string, title: string): SavedGame[] {
  const trimmed = title.trim();
  if (!trimmed) return loadSavedGames();
  const next = loadSavedGames().map((g) =>
    g.id === id ? { ...g, title: trimmed, updatedAt: Date.now() } : g
  );
  persistGames(next);
  return next;
}

export function deleteSavedGame(id: string): SavedGame[] {
  const next = loadSavedGames().filter((g) => g.id !== id);
  persistGames(next);
  return next;
}
