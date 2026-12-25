import type { House, HouseKind, Layout } from './layout';
import { bit, gridFrom, isSolved, popcount, propagate, type Grid } from './solver';

/**
 * Human-style solving techniques. They only rely on houses and peers, so they
 * hold on every board shape, including irregular and overlapping ones.
 */
export type Technique = 'single' | 'locked' | 'subset' | 'chain' | 'search';

export const TECHNIQUE_LEVEL: Record<Technique, number> = { single: 1, locked: 2, subset: 3, chain: 4, search: 5 };

/** What a technique saw. `cells` hold the argument together, `support` are further cells it rests on. */
type Pattern =
  | { kind: 'locked'; house: House; cells: number[]; digits: number }
  | { kind: 'naked' | 'hidden'; house: House; cells: number[]; digits: number }
  | { kind: 'turbot' | 'wing'; cells: number[]; support: number[]; digits: number };
/** With a listener, a technique stops after the first pattern that rules something out. */
type Seen = (p: Pattern) => void;

const open = (g: Grid, house: House) => house.cells.filter((c) => !g.done[c]);

/** If every spot for a digit in one house lies in a second house, clear it from the rest of the second. */
function locked(L: Layout, g: Grid, seen?: Seen): boolean {
  let hit = false;
  for (const house of L.houses) {
    for (let v = 1; v <= L.n; v++) {
      const b = bit(v);
      const spots = house.cells.filter((c) => g.cand[c] & b);
      if (spots.length < 2 || spots.length > 4) continue;
      for (const o of L.peers[spots[0]]) {
        if (!(g.cand[o] & b) || spots.includes(o)) continue;
        if (spots.every((s) => L.peerSet[s].has(o))) (g.cand[o] &= ~b), (hit = true);
      }
      if (hit && seen) return seen({ kind: 'locked', house, cells: spots, digits: b }), true;
    }
  }
  return hit;
}

/** Naked and hidden pairs, and triples if `most` allows. */
function subsets(L: Layout, g: Grid, seen?: Seen, most = 3): boolean {
  let hit = false;
  for (const house of L.houses) {
    const cells = open(g, house);
    const m = cells.length;
    if (m < 4) continue;
    const keepOnly = (idx: number[], mask: number, others: boolean) => {
      cells.forEach((c, i) => {
        const inside = idx.includes(i);
        const drop = others ? (inside ? 0 : mask) : inside ? ~mask : 0;
        if (g.cand[c] & drop) (g.cand[c] &= ~drop), (hit = true);
      });
      if (hit && seen) seen({ kind: others ? 'naked' : 'hidden', house, cells: idx.map((i) => cells[i]), digits: mask });
      return hit && !!seen;
    };
    for (let i = 0; i < m; i++)
      for (let j = i + 1; j < m; j++) {
        const two = g.cand[cells[i]] | g.cand[cells[j]];
        if (popcount(two) === 2 && keepOnly([i, j], two, true)) return true;
        for (let k = j + 1; most > 2 && k < m; k++) {
          const three = two | g.cand[cells[k]];
          if (popcount(three) === 3 && keepOnly([i, j, k], three, true)) return true;
        }
      }
    if (hit) return true;
    const digits: { b: number; where: number }[] = [];
    for (let v = 1; v <= L.n; v++) {
      let where = 0;
      cells.forEach((c, i) => g.cand[c] & bit(v) && (where |= 1 << i));
      if (where) digits.push({ b: bit(v), where });
    }
    const idxOf = (where: number) => cells.map((_, i) => i).filter((i) => where & (1 << i));
    for (let i = 0; i < digits.length; i++)
      for (let j = i + 1; j < digits.length; j++) {
        const two = digits[i].where | digits[j].where;
        if (popcount(two) === 2 && keepOnly(idxOf(two), digits[i].b | digits[j].b, false)) return true;
        for (let k = j + 1; most > 2 && k < digits.length; k++) {
          const three = two | digits[k].where;
          if (popcount(three) === 3 && keepOnly(idxOf(three), digits[i].b | digits[j].b | digits[k].b, false)) return true;
        }
      }
    if (hit) return true;
  }
  return false;
}

/** X-wing, skyscraper, two-string kite (all "turbot" patterns) and XY-wing. */
function chains(L: Layout, g: Grid, seen?: Seen): boolean {
  let hit = false;
  const clearSeen = (a: number, b2: number, mask: number) => {
    for (const x of L.peers[a])
      if (x !== b2 && g.cand[x] & mask && L.peerSet[b2].has(x)) (g.cand[x] &= ~mask), (hit = true);
  };
  for (let v = 1; v <= L.n; v++) {
    const b = bit(v);
    const links: [number, number][] = [];
    for (const house of L.houses) {
      const s = house.cells.filter((c) => g.cand[c] & b);
      if (s.length === 2) links.push([s[0], s[1]]);
    }
    for (let i = 0; i < links.length; i++)
      for (let j = i + 1; j < links.length; j++)
        for (const [a1, a2] of [links[i], [links[i][1], links[i][0]]])
          for (const [b1, b2] of [links[j], [links[j][1], links[j][0]]]) {
            if (new Set([a1, a2, b1, b2]).size < 4 || !L.peerSet[a1].has(b1)) continue;
            clearSeen(a2, b2, b); // a1 and b1 can't both hold v, so a2 or b2 does
            if (hit) return seen?.({ kind: 'turbot', cells: [a2, b2], support: [a1, b1], digits: b }), true;
          }
  }
  for (let p = 0; p < L.size; p++) {
    if (popcount(g.cand[p]) !== 2) continue;
    const wings = L.peers[p].filter((w) => popcount(g.cand[w]) === 2 && popcount(g.cand[w] & g.cand[p]) === 1);
    for (let i = 0; i < wings.length; i++)
      for (let j = i + 1; j < wings.length; j++) {
        const [a, c] = [g.cand[wings[i]], g.cand[wings[j]]];
        const z = a & c;
        if (popcount(z) !== 1 || z & g.cand[p]) continue;
        clearSeen(wings[i], wings[j], z);
        if (hit) return seen?.({ kind: 'wing', cells: [wings[i], wings[j]], support: [p], digits: z }), true;
      }
  }
  return false;
}

const STEPS: [Technique, (L: Layout, g: Grid) => boolean][] = [
  ['locked', locked],
  ['subset', subsets],
  ['chain', chains],
];

/** Solves by logic up to `maxLevel`. Level 5 means these techniques were not enough. */
export function grade(L: Layout, givens: ArrayLike<number>, maxLevel = 4): number {
  const g = gridFrom(L, givens);
  let level = 1;
  for (;;) {
    if (!propagate(L, g)) return 5;
    if (isSolved(g)) return level;
    const step = STEPS.find(([t, fn]) => TECHNIQUE_LEVEL[t] <= maxLevel && fn(L, g));
    if (!step) return 5;
    level = Math.max(level, TECHNIQUE_LEVEL[step[0]]);
  }
}

export type HintReason =
  | { kind: 'wrong' }
  /** The notes of a cell lack its digit. */
  | { kind: 'missing' }
  /** Notes that a digit on the board has ruled out. */
  | { kind: 'placed' }
  /** `noted` if it follows from the player's notes rather than from the digits alone. */
  | { kind: 'house'; house: HouseKind; noted: boolean }
  | { kind: 'cell'; noted: boolean }
  /** `shared` is the other house that all cells lie in, if there is one. */
  | { kind: 'locked'; house: HouseKind; shared: HouseKind | null }
  | { kind: 'naked' | 'hidden'; house: HouseKind; size: number }
  | { kind: 'turbot' }
  /** `pivot` are the two digits of the cell between the wings. */
  | { kind: 'wing'; pivot: number[] }
  | { kind: 'none' };

export type NoteChange = [cell: number, mask: number];

export interface Hint {
  /** The cell to fill in or look at, or -1 if the hint is about notes in several cells. */
  cell: number;
  /** The digit to fill in, or 0 if the hint is about something else. */
  value: number;
  /** The digits the reason is about. */
  digits: number[];
  /** Why, in a form the interface can put into words. */
  reason: HintReason;
  /** Cells worth highlighting along with the hint. */
  area: number[];
  /** The cells that carry the argument. */
  clue: number[];
  /** Candidates that can go. */
  remove: NoteChange[];
  /** What the notes become if the player accepts. */
  notes: NoteChange[];
  /** The player does not keep full notes, so accepting pencils them in everywhere. */
  fills: boolean;
  /** Candidates in the cells involved, for players who have not noted them. */
  show: NoteChange[];
}

const digitsOf = (mask: number) => Array.from({ length: 32 - Math.clz32(mask) }, (_, i) => i + 1).filter((v) => mask & bit(v));

/** From easy to hard, so that a hint never uses a harder idea than needed. */
const EXPLAINED: ((L: Layout, g: Grid, seen: Seen) => boolean)[] = [
  locked, (L, g, seen) => subsets(L, g, seen, 2), subsets, chains,
];

/**
 * Next step for a board without wrong digits: a digit to fill in or, if none follows yet, candidates to
 * remove. Notes count as knowledge only if the player keeps them for nearly every cell. A few scattered
 * notes usually mark favourites, and what is missing from them has not been ruled out.
 * `ignoreOutdated` is for boards that cross out outdated notes anyway.
 */
export function findHint(L: Layout, values: ArrayLike<number>, solution: ArrayLike<number>, notes: ArrayLike<number> = [], opts: { ignoreOutdated?: boolean } = {}): Hint | null {
  const g = gridFrom(L, values);
  const empty: number[] = [];
  for (let i = 0; i < L.size; i++) {
    if (!values[i]) { empty.push(i); continue; }
    g.done[i] = 1;
    for (const p of L.peers[i]) if (!values[p]) g.cand[p] &= ~bit(values[i]);
  }
  if (!empty.length) return null;
  const rules = g.cand.slice();
  const full = empty.filter((c) => notes[c]).length >= empty.length * 0.75;
  const make = (h: Partial<Hint> & Pick<Hint, 'reason'>): Hint =>
    ({ cell: -1, value: 0, digits: [], area: [], clue: [], remove: [], notes: [], fills: false, show: [], ...h });

  const single = (noted: boolean): Hint | null => {
    for (const house of L.houses)
      for (let v = 1; v <= L.n; v++) {
        const spots = house.cells.filter((c) => g.cand[c] & bit(v));
        if (spots.length === 1 && !values[spots[0]] && solution[spots[0]] === v)
          return make({ cell: spots[0], value: v, digits: [v], area: house.cells, reason: { kind: 'house', house: house.kind, noted } });
      }
    const cell = empty.find((c) => g.cand[c] === bit(solution[c]));
    if (cell === undefined) return null;
    return make({ cell, value: solution[cell], digits: [solution[cell]], area: L.peers[cell], reason: { kind: 'cell', noted } });
  };

  const easy = single(false);
  if (easy) return easy;

  if (full) {
    const lacking = empty.find((c) => notes[c] && !(notes[c] & bit(solution[c])));
    if (lacking !== undefined) return make({ cell: lacking, reason: { kind: 'missing' }, notes: [[lacking, rules[lacking]]] });
    for (const c of empty) if (notes[c]) g.cand[c] &= notes[c];
    const next = single(true);
    if (next) return next;
    const stale = empty.filter((c) => notes[c] & ~rules[c]);
    if (stale.length && !opts.ignoreOutdated) return make({
      reason: { kind: 'placed' }, remove: stale.map((c) => [c, notes[c] & ~rules[c]]), notes: stale.map((c) => [c, notes[c] & rules[c]]),
    });
  }

  const before = g.cand.slice();
  for (const find of EXPLAINED) {
    let pattern: Pattern | undefined;
    if (!find(L, g, (p) => { pattern = p; }) || !pattern) continue;
    const p: Pattern = pattern;
    const changed = empty.filter((c) => g.cand[c] !== before[c]);
    const support = 'support' in p ? p.support : p.house.cells;
    let reason: HintReason;
    if (p.kind === 'locked') {
      const shared = L.houses.find((h) => h !== p.house && [...p.cells, ...changed].every((c) => h.cells.includes(c)));
      reason = { kind: p.kind, house: p.house.kind, shared: shared?.kind ?? null };
    } else if (p.kind === 'wing') reason = { kind: p.kind, pivot: digitsOf(before[p.support[0]]) };
    else if (p.kind === 'naked' || p.kind === 'hidden') reason = { kind: p.kind, house: p.house.kind, size: p.cells.length };
    else reason = { kind: 'turbot' };
    const involved = new Set([...p.cells, ...support.filter((c) => !values[c]), ...changed]);
    return make({
      digits: digitsOf(p.digits), reason, area: support, clue: p.cells, fills: !full,
      remove: changed.map((c) => [c, before[c] & ~g.cand[c]]),
      notes: (full ? changed : empty).map((c) => [c, full && notes[c] ? notes[c] & ~(before[c] & ~g.cand[c]) : g.cand[c]]),
      show: [...involved].map((c) => [c, full && notes[c] ? notes[c] : before[c]]),
    });
  }

  const cell = empty.reduce((a, c) => (popcount(g.cand[c]) < popcount(g.cand[a]) ? c : a));
  return make({ cell, value: solution[cell], digits: [solution[cell]], reason: { kind: 'none' } });
}
