import { grade } from './logic';
import { buildLayout, type Layout, type LayoutSpec } from './layout';
import { makeRng, shuffle, type Rng } from './rng';
import { gridFrom, search, staysUnique, valuesOf } from './solver';
import { makeSpec, type Difficulty, type ShapeId } from './variants';

export interface PuzzleRequest {
  shape: ShapeId;
  n: number;
  difficulty: Difficulty;
  seed: string;
  /** Show ornaments instead of digits. Display only: it does not affect the puzzle. */
  christmas?: boolean;
}

export interface Puzzle extends PuzzleRequest {
  spec: LayoutSpec;
  givens: number[];
  solution: number[];
  /** Hardest technique level needed: 1 singles … 4 wings, 5 beyond those. */
  level: number;
}

interface Target {
  /** Digging never leaves a puzzle needing more than this level. */
  max: number;
  /** Puzzles below this level are rejected while attempts remain. */
  min: number;
  /** Share of cells to keep as clues; 0 digs as far as possible. */
  clues: number;
}

const TARGET: Record<Difficulty, Target> = {
  easy: { max: 1, min: 1, clues: 0.47 },
  medium: { max: 1, min: 1, clues: 0.35 },
  hard: { max: 3, min: 2, clues: 0 },
  expert: { max: 4, min: 4, clues: 0 },
  extreme: { max: 5, min: 5, clues: 0 },
};

function makeSolution(shape: ShapeId, n: number, rng: Rng): { L: Layout; solution: number[] } {
  // Some jigsaw region sets have no solution, so a stuck search starts over.
  for (;;) {
    const L = buildLayout(makeSpec(shape, n, rng));
    const g = search(L, gridFrom(L, new Array(L.size).fill(0)), { nodes: L.size * 4 }, rng);
    if (g) return { L, solution: valuesOf(g) };
  }
}

function dig(L: Layout, solution: number[], target: Target, rng: Rng): number[] {
  const givens = solution.slice();
  const keep = Math.round(L.size * target.clues);
  let clues = L.size;
  for (const cell of shuffle([...givens.keys()], rng)) {
    if (clues <= keep) break;
    givens[cell] = 0;
    // A puzzle solved by logic alone is unique by construction.
    const ok = target.max < 5
      ? grade(L, givens, target.max) <= target.max
      : staysUnique(L, givens, cell, solution[cell], 2000);
    if (ok) clues--;
    else givens[cell] = solution[cell];
  }
  return givens;
}

/** Deterministic for a given request, so attempts are capped by count rather than time. */
export function generatePuzzle(req: PuzzleRequest, onProgress?: (done: number) => void): Puzzle {
  const rng = makeRng([req.shape, req.n, req.difficulty, req.seed].join('/'));
  const target = TARGET[req.difficulty];
  let best: Puzzle | null = null;
  for (let attempt = 0; ; attempt++) {
    const { L, solution } = makeSolution(req.shape, req.n, rng);
    const attempts = target.min === 1 ? 1 : L.size <= 100 ? 40 : L.size <= 160 ? 14 : 3;
    onProgress?.(attempt / attempts);
    const givens = dig(L, solution, target, rng);
    const level = grade(L, givens);
    if (!best || level > best.level) best = { ...req, spec: L.spec, givens, solution, level };
    if (best.level >= target.min || attempt + 1 >= attempts) return best;
  }
}
