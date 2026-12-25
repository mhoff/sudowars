import { describe, expect, it } from 'vitest';
import { generatePuzzle } from '../src/engine/generator';
import { buildLayout, isValidSpec } from '../src/engine/layout';
import { findHint, grade } from '../src/engine/logic';
import { bit, isUnique, solve } from '../src/engine/solver';
import { fillNotes, newBoard, setNotes, setValue, type BoardState } from '../src/game/board';
import { SHAPES } from '../src/engine/variants';

const parse = (s: string) => [...s].map(Number);
const classic = buildLayout({ n: 9, boxW: 3, boxH: 3, grids: [[0, 0]] });

describe('solver', () => {
  it('solves a known puzzle and proves it unique', () => {
    const p = parse('530070000600195000098000060800060003400803001700020006060000280000419005000080079');
    const s = solve(classic, p)!;
    expect(s.join('')).toBe('534678912672195348198342567859761423426853791713924856961537284287419635345286179');
    expect(isUnique(classic, p, s)).toBe(true);
    p[0] = p[1] = p[4] = p[9] = 0;
    p.fill(0, 27, 54);
    expect(isUnique(classic, p, s)).toBe(false);
  });
  it('rejects contradictions', () => {
    const p = new Array(81).fill(0);
    p[0] = p[1] = 5;
    expect(solve(classic, p)).toBeNull();
  });
});

describe('layout', () => {
  it('shares boxes between overlapping grids', () => {
    const L = buildLayout({ n: 9, boxW: 3, boxH: 3, grids: [[0, 0], [0, 12], [6, 6], [12, 0], [12, 12]] });
    expect(L.size).toBe(369);
    expect(L.houses.filter((h) => h.kind === 'box')).toHaveLength(41);
  });
  it('refuses malformed specs', () => {
    expect(isValidSpec({ n: 9, boxW: 3, boxH: 3, grids: [[0, 0]] })).toBe(true);
    expect(isValidSpec({ n: 9, boxW: 3, boxH: 2, grids: [[0, 0]] })).toBe(false);
    expect(isValidSpec({ n: 4, boxW: 2, boxH: 2, grids: [[0, 0]], regions: new Array(16).fill(0) })).toBe(false);
    expect(isValidSpec({ n: 9, boxW: 3, boxH: 3, grids: [[0, 1e9]] })).toBe(false);
    expect(isValidSpec(null)).toBe(false);
  });
});

describe('generator', () => {
  for (const shape of SHAPES)
    for (const size of shape.sizes)
      for (const difficulty of size.difficulties)
        it(`${shape.id} ${size.n} ${difficulty}`, () => {
          const req = { shape: shape.id, n: size.n, difficulty };
          let ms = 0;
          const levels: number[] = [];
          let clues = 0;
          const runs = Number(process.env.RUNS ?? 1);
          for (let i = 0; i < runs; i++) {
            const t = performance.now();
            const p = generatePuzzle({ ...req, seed: `t${i}` });
            ms = Math.max(ms, performance.now() - t);
            const L = buildLayout(p.spec);
            expect(isValidSpec(p.spec)).toBe(true);
            for (const h of L.houses) expect(new Set(h.cells.map((c) => p.solution[c])).size).toBe(L.n);
            p.givens.forEach((g, c) => g && expect(g).toBe(p.solution[c]));
            expect(isUnique(L, p.givens, p.solution)).toBe(true);
            expect(p.level).toBe(grade(L, p.givens));
            levels.push(p.level);
            clues = p.givens.filter(Boolean).length / L.size;
          }
          if (process.env.RUNS) console.log(`${shape.id} ${size.n} ${difficulty} levels=${levels} clues=${clues.toFixed(2)} max=${ms.toFixed(0)}ms`);
        }, 120_000);

  it('is reproducible from its seed', () => {
    const req = { shape: 'jigsaw', n: 7, difficulty: 'hard', seed: 'x' } as const;
    expect(generatePuzzle(req)).toEqual(generatePuzzle(req));
  });
});

describe('hints', () => {
  /** Follows every hint to the end, as a player would, and checks each claim against the solution. */
  const follow = (req: Parameters<typeof generatePuzzle>[0], seen: Record<string, number> = {}) => {
    const p = generatePuzzle(req);
    const L = buildLayout(p.spec);
    let b = newBoard(p.givens);
    for (let h; (h = findHint(L, b.values, p.solution, b.notes)); ) {
      const { reason } = h;
      seen[reason.kind] = (seen[reason.kind] ?? 0) + 1;
      for (const [c, mask] of h.remove) expect(mask & bit(p.solution[c])).toBe(0);
      if (reason.kind === 'locked') for (const [, mask] of h.remove) expect(mask).toBe(bit(h.digits[0]));
      if (reason.kind === 'naked' || reason.kind === 'hidden') {
        expect(h.clue.map((c) => p.solution[c]).sort((x, y) => x - y)).toEqual(h.digits);
        expect(h.digits.length).toBe(reason.size);
        expect(h.clue.length).toBe(reason.size);
      }
      if (reason.kind === 'turbot' || reason.kind === 'wing') {
        expect(h.clue.some((c) => p.solution[c] === h.digits[0])).toBe(true);
        for (const [c] of h.remove) expect(h.clue.every((x) => L.peerSet[x].has(c))).toBe(true);
      }
      if (reason.kind === 'wing') expect(reason.pivot).toContain(p.solution[h.area[0]]);
      const next: BoardState = h.value ? setValue(L, b, h.cell, h.value) : setNotes(b, h.notes);
      expect(next).not.toBe(b); // every hint moves the game on
      b = next;
    }
    expect(b.values).toEqual(p.solution);
    return seen;
  };

  it('leads to the solution and is right at every step, on every shape', () => {
    const seen: Record<string, number> = {};
    for (const { id, sizes } of SHAPES) for (const { n, difficulties } of sizes) if (n <= 9)
      for (const seed of ['a', 'b']) follow({ shape: id, n, difficulty: difficulties.at(-1)!, seed }, seen);
    expect(Object.keys(seen)).toEqual(expect.arrayContaining(['house', 'cell', 'locked', 'naked', 'hidden', 'turbot', 'wing']));
  }, 60_000);

  // The top row can only take 7, 8 and 9 in its last three cells, which rules them out in the rest of box 3.
  const board = () => {
    const solution = parse('123456789456789123789123456214365897365897214897214365531642978642978531978531642');
    const values = solution.map((v, i) => ([3, 4, 5, 9, 10, 11, 18, 19, 20].includes(i) ? v : 0));
    return { solution, values };
  };

  it('explains why candidates can go, before it fills in a digit', () => {
    const { solution, values } = board();
    const h = findHint(classic, values, solution)!;
    expect(h).toMatchObject({ value: 0, fills: true, reason: { kind: 'locked', house: 'row', shared: 'box' }, clue: [6, 7, 8] });
    expect(h.remove.every(([c, mask]) => [15, 16, 17, 24, 25, 26].includes(c) && mask === bit(h.digits[0]))).toBe(true);
    const after = setNotes(newBoard(values), h.notes);
    expect(after.notes.filter(Boolean).length).toBe(values.filter((v) => !v).length);
    const again = findHint(classic, values, solution, after.notes)!;
    expect(again.fills).toBe(false);
    expect(again.digits).not.toEqual(h.digits);
  });

  it('does not take a few scattered notes for the only candidates', () => {
    const { solution, values } = board();
    const notes = values.map(() => 0);
    notes[80] = bit(solution[80]);
    notes[70] = bit(solution[70] % 9 + 1);
    expect(findHint(classic, values, solution, notes)!.reason.kind).toBe('locked');
  });

  it('points out full notes that lack the right digit or are out of date', () => {
    const { solution, values } = board();
    const { notes } = fillNotes(classic, newBoard(values));
    const lacking = notes.with(80, notes[80] & ~bit(solution[80]));
    expect(findHint(classic, values, solution, lacking)).toMatchObject({ cell: 80, value: 0, reason: { kind: 'missing' }, notes: [[80, notes[80]]] });
    const stale = notes.with(6, notes[6] | bit(values[3]));
    expect(findHint(classic, values, solution, stale)).toMatchObject({ reason: { kind: 'placed' }, remove: [[6, bit(values[3])]], notes: [[6, notes[6]]] });
    // Where they are crossed out anyway, they are no news, but a removal must not take them along.
    const next = findHint(classic, values, solution, stale, { ignoreOutdated: true })!;
    expect(next.reason.kind).toBe('locked');
    for (const [c, mask] of next.notes) expect(mask).toBe(stale[c] & ~next.remove.find(([x]) => x === c)![1]);
    const one = notes.with(80, bit(solution[80]));
    expect(findHint(classic, values, solution, one)).toMatchObject({ cell: 80, value: solution[80], reason: { kind: 'cell', noted: true } });
  });

  it('keeps other notes when one cell has none', () => {
    const { solution, values } = board();
    const { notes } = fillNotes(classic, newBoard(values));
    const h = findHint(classic, values, solution, notes.with(40, 0))!;
    expect(h.fills).toBe(false);
    expect(h.notes.length).toBe(h.remove.length);
  });
});
