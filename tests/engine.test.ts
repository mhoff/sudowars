import { describe, expect, it } from 'vitest';
import { generatePuzzle } from '../src/engine/generator';
import { buildLayout, isValidSpec } from '../src/engine/layout';
import { findHint, grade } from '../src/engine/logic';
import { isUnique, solve } from '../src/engine/solver';
import { glyph, SHAPES } from '../src/engine/variants';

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
        it(`${shape.id} ${size.label} ${difficulty}`, () => {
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
          if (process.env.RUNS) console.log(`${shape.id} ${size.label} ${difficulty} levels=${levels} clues=${clues.toFixed(2)} max=${ms.toFixed(0)}ms`);
        }, 120_000);

  it('is reproducible from its seed', () => {
    const req = { shape: 'jigsaw', n: 7, difficulty: 'hard', seed: 'x' } as const;
    expect(generatePuzzle(req)).toEqual(generatePuzzle(req));
  });
});

describe('hints', () => {
  it('always leads to the solution', () => {
    const p = generatePuzzle({ shape: 'classic', n: 9, difficulty: 'expert', seed: 'hint' });
    const L = buildLayout(p.spec);
    const v = p.givens.slice();
    for (let h; (h = findHint(L, v, p.solution, glyph)); ) {
      expect(v[h.cell]).toBe(0);
      v[h.cell] = h.value;
    }
    expect(v).toEqual(p.solution);
  });
});
