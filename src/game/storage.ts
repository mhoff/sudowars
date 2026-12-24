import { signal } from '@preact/signals';
import type { Puzzle } from '../engine/generator';
import { isValidSpec } from '../engine/layout';
import { randomCode } from '../engine/rng';
import { newBoard, type BoardState } from './board';

export interface SavedGame {
  id: string;
  puzzle: Puzzle;
  board: BoardState;
  /** Milliseconds actually played. */
  elapsed: number;
  hints: number;
  mistakes: number;
  updatedAt: number;
  finished: boolean;
}

export interface Record_ {
  solved: number;
  /** Fastest solve without hints, in milliseconds. */
  best: number | null;
}

const PREFIX = 'sudowars.v1.';
const MAX_GAMES = 20;

/** Set when the browser refuses to store progress, so the UI can say so. */
export const storageFailed = signal(false);

export function load<T>(key: string, fallback: T, area: Storage = localStorage): T {
  try {
    const raw = area.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown, area: Storage = localStorage): boolean {
  try {
    area.setItem(PREFIX + key, JSON.stringify(value));
    if (area === localStorage) storageFailed.value = false;
    return true;
  } catch {
    if (area === localStorage) storageFailed.value = true;
    return false;
  }
}

export const remove = (key: string, area: Storage = localStorage) => {
  try { area.removeItem(PREFIX + key); } catch { /* nothing stored */ }
};

function isUsable(g: SavedGame | null): g is SavedGame {
  const n = g?.puzzle?.givens?.length;
  return !!g && !!n && isValidSpec(g.puzzle.spec) && g.board?.values?.length === n && g.board.notes?.length === n;
}

/** Newest first. Each game has its own key so saving one move stays cheap. */
const readIndex = () => load<string[]>('games', []);

export const loadGame = (id: string): SavedGame | null => {
  const g = load<SavedGame | null>('game.' + id, null);
  return isUsable(g) ? g : null;
};

export const listGames = (): SavedGame[] =>
  readIndex().map(loadGame).filter((g) => g !== null).filter((g) => !g.finished);

export function storeGame(g: SavedGame): void {
  save('game.' + g.id, g);
  const index = readIndex();
  if (index[0] === g.id) return;
  const next = [g.id, ...index.filter((i) => i !== g.id)];
  next.splice(MAX_GAMES).forEach((id) => remove('game.' + id));
  save('games', next);
}

export function deleteGame(id: string): void {
  remove('game.' + id);
  save('games', readIndex().filter((i) => i !== id));
}

export function createGame(puzzle: Puzzle): SavedGame {
  const g: SavedGame = {
    id: randomCode(8), puzzle, board: newBoard(puzzle.givens),
    elapsed: 0, hints: 0, mistakes: 0, updatedAt: Date.now(), finished: false,
  };
  storeGame(g);
  return g;
}

const recordKey = (p: Pick<Puzzle, 'shape' | 'n' | 'difficulty'>) => `${p.shape}.${p.n}.${p.difficulty}`;

export const getRecord = (p: Pick<Puzzle, 'shape' | 'n' | 'difficulty'>): Record_ =>
  load<Record<string, Record_>>('records', {})[recordKey(p)] ?? { solved: 0, best: null };

/** Returns true if this was a new best time. */
export function recordSolve(g: SavedGame): boolean {
  const all = load<Record<string, Record_>>('records', {});
  const old = getRecord(g.puzzle);
  const isBest = g.hints === 0 && (old.best === null || g.elapsed < old.best);
  all[recordKey(g.puzzle)] = { solved: old.solved + 1, best: isBest ? g.elapsed : old.best };
  save('records', all);
  return isBest;
}
