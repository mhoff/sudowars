import type { Layout } from './layout';
import { randInt, type Rng } from './rng';

export const fullMask = (n: number) => (1 << n) - 1;
export const bit = (v: number) => 1 << (v - 1);
export const valueOf = (mask: number) => 32 - Math.clz32(mask);
export function popcount(x: number): number {
  x -= (x >> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
  return (((x + (x >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
}

export interface Grid {
  /** Candidate bitmask per cell. */
  cand: Int32Array;
  /** 1 once a cell's single value has been removed from its peers. */
  done: Uint8Array;
}

export function gridFrom(L: Layout, values: ArrayLike<number>): Grid {
  const full = fullMask(L.n);
  const cand = new Int32Array(L.size);
  for (let i = 0; i < L.size; i++) cand[i] = values[i] ? bit(values[i]) : full;
  return { cand, done: new Uint8Array(L.size) };
}

const clone = (g: Grid): Grid => ({ cand: g.cand.slice(), done: g.done.slice() });

/** Runs naked and hidden singles to a fixpoint. Returns false on contradiction. */
export function propagate(L: Layout, g: Grid): boolean {
  const { cand, done } = g;
  const full = fullMask(L.n);
  for (;;) {
    let changed = false;
    for (let i = 0; i < cand.length; i++) {
      if (done[i]) continue;
      const c = cand[i];
      if (c === 0) return false;
      if (c & (c - 1)) continue;
      done[i] = 1;
      changed = true;
      const peers = L.peers[i];
      for (let k = 0; k < peers.length; k++) {
        const p = peers[k];
        if (cand[p] & c && (cand[p] &= ~c) === 0) return false;
      }
    }
    if (changed) continue;
    for (let h = 0; h < L.houses.length; h++) {
      const cells = L.houses[h].cells;
      let once = 0;
      let twice = 0;
      for (let k = 0; k < cells.length; k++) {
        const c = cand[cells[k]];
        twice |= once & c;
        once |= c;
      }
      if (once !== full) return false;
      const hidden = once & ~twice;
      if (!hidden) continue;
      for (let k = 0; k < cells.length; k++) {
        const x = cand[cells[k]] & hidden;
        if (!x || cand[cells[k]] === x) continue;
        if (x & (x - 1)) return false;
        cand[cells[k]] = x;
        changed = true;
      }
    }
    if (!changed) return true;
  }
}

export const isSolved = (g: Grid) => g.done.every((d) => d === 1);

export interface Budget {
  nodes: number;
}

/**
 * Finds one solution. Returns null if there is none, or undefined if the node
 * budget ran out before that could be decided.
 */
export function search(L: Layout, g: Grid, budget: Budget, rng?: Rng): Grid | null | undefined {
  if (budget.nodes-- <= 0) return undefined;
  if (!propagate(L, g)) return null;
  let best = -1;
  let bestN = 99;
  let ties = 0;
  for (let i = 0; i < L.size; i++) {
    if (g.done[i]) continue;
    const p = popcount(g.cand[i]);
    if (p < bestN) (best = i), (bestN = p), (ties = 1);
    else if (rng && p === bestN && randInt(rng, ++ties) === 0) best = i;
    if (bestN === 2 && !rng) break;
  }
  if (best < 0) return g;
  let options = g.cand[best];
  while (options) {
    let pick = options & -options;
    if (rng) for (let k = randInt(rng, popcount(options)), o = options; k > 0; k--) (o &= o - 1), (pick = o & -o);
    options &= ~pick;
    const next = clone(g);
    next.cand[best] = pick;
    const res = search(L, next, budget, rng);
    if (res !== null) return res;
  }
  return null;
}

export const valuesOf = (g: Grid) => Array.from(g.cand, valueOf);

export function solve(L: Layout, values: ArrayLike<number>, nodes = 200_000): number[] | null {
  const g = search(L, gridFrom(L, values), { nodes });
  return g ? valuesOf(g) : null;
}

/** True only if `solution` is provably the single solution for these givens. */
export function isUnique(L: Layout, givens: ArrayLike<number>, solution: ArrayLike<number>, nodes = 200_000): boolean {
  // Any second solution differs from the known one in some empty cell.
  const budget = { nodes };
  const g = gridFrom(L, givens);
  if (!propagate(L, g)) return false;
  for (let i = 0; i < L.size; i++) {
    if (g.done[i]) continue;
    const alt = clone(g);
    alt.cand[i] &= ~bit(solution[i]);
    if (search(L, alt, budget) !== null) return false;
    // Cell i is now proven, which speeds up the remaining checks.
    g.cand[i] = bit(solution[i]);
    if (!propagate(L, g)) return false;
  }
  return true;
}

/** Whether a unique puzzle stays unique after clearing `cell`. `givens[cell]` must already be 0. */
export function staysUnique(L: Layout, givens: ArrayLike<number>, cell: number, value: number, nodes: number): boolean {
  const g = gridFrom(L, givens);
  g.cand[cell] &= ~bit(value);
  return search(L, g, { nodes }) === null;
}
