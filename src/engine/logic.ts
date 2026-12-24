import type { House, Layout } from './layout';
import { bit, gridFrom, isSolved, popcount, propagate, valueOf, type Grid } from './solver';

/**
 * Human-style solving techniques. They only rely on houses and peers, so they
 * hold on every board shape, including irregular and overlapping ones.
 */
export type Technique = 'single' | 'locked' | 'subset' | 'chain' | 'search';

export const TECHNIQUE_LEVEL: Record<Technique, number> = { single: 1, locked: 2, subset: 3, chain: 4, search: 5 };

const open = (g: Grid, house: House) => house.cells.filter((c) => !g.done[c]);

/** If every spot for a digit in one house lies in a second house, clear it from the rest of the second. */
function locked(L: Layout, g: Grid): boolean {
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
    }
  }
  return hit;
}

/** Naked and hidden pairs and triples. */
function subsets(L: Layout, g: Grid): boolean {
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
    };
    for (let i = 0; i < m; i++)
      for (let j = i + 1; j < m; j++) {
        const two = g.cand[cells[i]] | g.cand[cells[j]];
        if (popcount(two) === 2) keepOnly([i, j], two, true);
        for (let k = j + 1; k < m; k++) {
          const three = two | g.cand[cells[k]];
          if (popcount(three) === 3) keepOnly([i, j, k], three, true);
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
        if (popcount(two) === 2) keepOnly(idxOf(two), digits[i].b | digits[j].b, false);
        for (let k = j + 1; k < digits.length; k++) {
          const three = two | digits[k].where;
          if (popcount(three) === 3) keepOnly(idxOf(three), digits[i].b | digits[j].b | digits[k].b, false);
        }
      }
    if (hit) return true;
  }
  return false;
}

/** X-wing, skyscraper, two-string kite (all "turbot" patterns) and XY-wing. */
function chains(L: Layout, g: Grid): boolean {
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
            if (hit) return true;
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
        if (hit) return true;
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

export interface Hint {
  cell: number;
  value: number;
  text: string;
  /** Cells worth highlighting along with the hint. */
  area: number[];
}

const HOUSE_LABEL: Record<House['kind'], string> = {
  row: 'row', column: 'column', box: 'box', region: 'region', diagonal: 'diagonal', window: 'window',
};

/** Next sensible placement for a board without mistakes. */
export function findHint(L: Layout, values: ArrayLike<number>, solution: ArrayLike<number>, glyph: (v: number) => string): Hint | null {
  const g = gridFrom(L, values);
  for (let i = 0; i < L.size; i++) {
    if (!values[i]) continue;
    g.done[i] = 1;
    for (const p of L.peers[i]) if (!values[p]) g.cand[p] &= ~bit(values[i]);
  }
  let hardest: Technique = 'single';
  for (;;) {
    const lead = hardest === 'single' ? '' : `${{ locked: 'Rule out candidates with a locked digit', subset: 'Look for a pair or triple', chain: 'Look for a wing pattern', search: '' }[hardest]}, then: `;
    for (const house of L.houses)
      for (let v = 1; v <= L.n; v++) {
        const spots = house.cells.filter((c) => !g.done[c] && g.cand[c] & bit(v));
        if (spots.length === 1 && solution[spots[0]] === v && !house.cells.some((c) => values[c] === v))
          return { cell: spots[0], value: v, area: house.cells, text: `${lead}${glyph(v)} fits only one cell in this ${HOUSE_LABEL[house.kind]}.` };
      }
    for (let i = 0; i < L.size; i++)
      if (!g.done[i] && popcount(g.cand[i]) === 1 && valueOf(g.cand[i]) === solution[i])
        return { cell: i, value: solution[i], area: L.peers[i], text: `${lead}${lead ? 'only' : 'Only'} ${glyph(solution[i])} is left for this cell.` };
    const step = STEPS.find(([, fn]) => fn(L, g));
    if (!step) break;
    if (TECHNIQUE_LEVEL[step[0]] > TECHNIQUE_LEVEL[hardest]) hardest = step[0];
  }
  let cell = -1;
  for (let i = 0; i < L.size; i++)
    if (!values[i] && (cell < 0 || popcount(g.cand[i]) < popcount(g.cand[cell]))) cell = i;
  if (cell < 0) return null;
  return { cell, value: solution[cell], area: [], text: `No simple step here. This cell is ${glyph(solution[cell])}.` };
}
