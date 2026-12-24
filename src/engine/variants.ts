import { randomRegions, type LayoutSpec } from './layout';
import type { Rng } from './rng';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'extreme';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert', 'extreme'];

export type ShapeId = 'classic' | 'jigsaw' | 'diagonal' | 'windoku' | 'twin' | 'samurai';

export interface Shape {
  id: ShapeId;
  name: string;
  rule: string;
  sizes: { n: number; label: string; difficulties: Difficulty[] }[];
}

const upTo = (d: Difficulty) => DIFFICULTIES.slice(0, DIFFICULTIES.indexOf(d) + 1);

export const SHAPES: Shape[] = [
  {
    id: 'classic', name: 'Classic', rule: 'Every row, column and box holds each digit once.',
    sizes: [
      { n: 4, label: '4×4', difficulties: upTo('medium') },
      { n: 6, label: '6×6', difficulties: upTo('medium') },
      { n: 8, label: '8×8', difficulties: upTo('extreme') },
      { n: 9, label: '9×9', difficulties: upTo('extreme') },
      { n: 10, label: '10×10', difficulties: upTo('extreme') },
      { n: 12, label: '12×12', difficulties: upTo('extreme') },
      { n: 16, label: '16×16', difficulties: upTo('extreme') },
    ],
  },
  {
    id: 'jigsaw', name: 'Jigsaw', rule: 'Irregular regions replace the boxes.',
    sizes: [
      { n: 5, label: '5×5', difficulties: upTo('medium') },
      { n: 6, label: '6×6', difficulties: upTo('hard') },
      { n: 7, label: '7×7', difficulties: upTo('hard') },
      { n: 8, label: '8×8', difficulties: upTo('extreme') },
      { n: 9, label: '9×9', difficulties: upTo('extreme') },
    ],
  },
  {
    id: 'diagonal', name: 'Diagonal', rule: 'Both long diagonals also hold each digit once.',
    sizes: [
      { n: 6, label: '6×6', difficulties: upTo('medium') },
      { n: 9, label: '9×9', difficulties: upTo('extreme') },
    ],
  },
  {
    id: 'windoku', name: 'Windoku', rule: 'Four shaded windows also hold each digit once.',
    sizes: [{ n: 9, label: '9×9', difficulties: upTo('extreme') }],
  },
  {
    id: 'twin', name: 'Twin', rule: 'Two 9×9 grids share one box.',
    sizes: [{ n: 9, label: '2 grids', difficulties: upTo('extreme') }],
  },
  {
    id: 'samurai', name: 'Samurai', rule: 'Five 9×9 grids overlap at the corners.',
    sizes: [{ n: 9, label: '5 grids', difficulties: upTo('extreme') }],
  },
];

export const shapeById = (id: string) => SHAPES.find((s) => s.id === id);

export function isValidChoice(shape: string, n: number, difficulty: string): boolean {
  const size = shapeById(shape)?.sizes.find((s) => s.n === n);
  return !!size && size.difficulties.includes(difficulty as Difficulty);
}

const BOX: Record<number, [w: number, h: number]> = {
  4: [2, 2], 5: [5, 1], 6: [3, 2], 7: [7, 1], 8: [4, 2], 9: [3, 3], 10: [5, 2], 12: [4, 3], 16: [4, 4],
};

export function makeSpec(shape: ShapeId, n: number, rng: Rng): LayoutSpec {
  const [boxW, boxH] = BOX[n];
  const base: LayoutSpec = { n, boxW, boxH, grids: [[0, 0]] };
  switch (shape) {
    case 'classic': return base;
    case 'jigsaw': return { ...base, regions: randomRegions(n, boxW, boxH, rng) };
    case 'diagonal': return { ...base, diagonals: true };
    case 'windoku': return { ...base, windows: true };
    case 'twin': return { ...base, grids: [[0, 0], [6, 6]] };
    case 'samurai': return { ...base, grids: [[0, 0], [0, 12], [6, 6], [12, 0], [12, 12]] };
  }
}

/** 1-9, then A-G for larger boards. */
export const glyph = (v: number) => (v === 0 ? '' : v < 10 ? String(v) : String.fromCharCode(55 + v));
