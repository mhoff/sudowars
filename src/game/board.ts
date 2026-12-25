import type { Layout } from '../engine/layout';
import { bit, fullMask } from '../engine/solver';

/** What becomes of a note once its digit is placed in the same row, column or other area. */
export const OUTDATED = ['remove', 'strike', 'keep'] as const;
export type Outdated = (typeof OUTDATED)[number];

type CellChange = [cell: number, value: number, note: number];

/** One player's view of a board. Treated as immutable: every operation returns a new object. */
export interface BoardState {
  givens: number[];
  values: number[];
  /** Pencil marks as a bitmask per cell. */
  notes: number[];
  /** Previous contents of the cells touched by each move. */
  undo: CellChange[][];
  redo: CellChange[][];
}

export const newBoard = (givens: number[]): BoardState => ({
  givens, values: givens.slice(), notes: givens.map(() => 0), undo: [], redo: [],
});

const UNDO_LIMIT = 500;

function swap(b: BoardState, changes: CellChange[]): { values: number[]; notes: number[]; inverse: CellChange[] } {
  const values = b.values.slice();
  const notes = b.notes.slice();
  const inverse = changes.map(([c]): CellChange => [c, b.values[c], b.notes[c]]);
  for (const [c, v, n] of changes) (values[c] = v), (notes[c] = n);
  return { values, notes, inverse };
}

function apply(b: BoardState, changes: CellChange[]): BoardState {
  if (!changes.length) return b;
  const { values, notes, inverse } = swap(b, changes);
  return { ...b, values, notes, undo: [...b.undo, inverse].slice(-UNDO_LIMIT), redo: [] };
}

/** The changes caused by writing a value: its own marks go, and optionally matching marks in its houses. */
export function valueChanges(L: Layout, b: Pick<BoardState, 'values' | 'notes'>, cell: number, value: number, tidy: boolean): CellChange[] {
  const out: CellChange[] = [[cell, value, 0]];
  if (value && tidy)
    for (const p of L.peers[cell]) if (b.notes[p] & bit(value)) out.push([p, b.values[p], b.notes[p] & ~bit(value)]);
  return out;
}

export function setValue(L: Layout, b: BoardState, cell: number, value: number, tidy = true): BoardState {
  if (b.givens[cell] || (b.values[cell] === value && !(value === 0 && b.notes[cell]))) return b;
  return apply(b, valueChanges(L, b, cell, value, tidy));
}

export function setNote(b: BoardState, cell: number, mask: number): BoardState {
  if (b.givens[cell] || b.values[cell] || b.notes[cell] === mask) return b;
  return apply(b, [[cell, 0, mask]]);
}

/** Rewrites the notes of several cells in one step. */
export const setNotes = (b: BoardState, notes: [cell: number, mask: number][]): BoardState =>
  apply(b, notes.flatMap(([c, mask]): CellChange[] => (b.values[c] || b.notes[c] === mask ? [] : [[c, 0, mask]])));

/** Pencils in every candidate the current values allow. */
export function fillNotes(L: Layout, b: BoardState): BoardState {
  const changes: CellChange[] = [];
  for (let c = 0; c < L.size; c++) {
    if (b.values[c]) continue;
    let mask = fullMask(L.n);
    for (const p of L.peers[c]) if (b.values[p]) mask &= ~bit(b.values[p]);
    if (mask !== b.notes[c]) changes.push([c, 0, mask]);
  }
  return apply(b, changes);
}

export const clearNotes = (b: BoardState): BoardState =>
  apply(b, b.notes.flatMap((n, c): CellChange[] => (n ? [[c, b.values[c], 0]] : [])));

export function undo(b: BoardState): BoardState {
  const last = b.undo.at(-1);
  if (!last) return b;
  const { values, notes, inverse } = swap(b, last);
  return { ...b, values, notes, undo: b.undo.slice(0, -1), redo: [...b.redo, inverse] };
}

export function redo(b: BoardState): BoardState {
  const last = b.redo.at(-1);
  if (!last) return b;
  const { values, notes, inverse } = swap(b, last);
  return { ...b, values, notes, redo: b.redo.slice(0, -1), undo: [...b.undo, inverse] };
}

/** Notes whose digit is already placed in the same row, column or other area, as a bitmask per cell. */
export function outdatedNotes(L: Layout, values: number[], notes: number[]): Map<number, number> {
  const out = new Map<number, number>();
  notes.forEach((note, c) => {
    if (!note || values[c]) return;
    let mask = 0;
    for (const p of L.peers[c]) if (values[p]) mask |= note & bit(values[p]);
    if (mask) out.set(c, mask);
  });
  return out;
}

/** Cells that repeat a digit within a house. */
export function conflicts(L: Layout, values: number[]): Set<number> {
  const out = new Set<number>();
  for (let c = 0; c < L.size; c++)
    if (values[c] && L.peers[c].some((p) => values[p] === values[c])) out.add(c);
  return out;
}

export const isFull = (values: number[]) => values.every(Boolean);
export const isCorrect = (values: number[], solution: number[]) => values.every((v, i) => v === solution[i]);
