import { randInt, type Rng } from './rng';

/** Serialisable description of a board's shape. Everything else is derived from it. */
export interface LayoutSpec {
  /** Digits per house. */
  n: number;
  boxW: number;
  boxH: number;
  /** Top-left corners of the n×n grids; more than one means overlapping grids. */
  grids: [row: number, col: number][];
  /** Irregular regions for single grids: region index per cell, row-major. */
  regions?: number[];
  diagonals?: boolean;
  windows?: boolean;
}

export type HouseKind = 'row' | 'column' | 'box' | 'region' | 'diagonal' | 'window';

export interface House {
  kind: HouseKind;
  index: number;
  cells: number[];
}

export interface Layout {
  spec: LayoutSpec;
  n: number;
  width: number;
  height: number;
  size: number;
  /** Row and column of each cell. */
  row: number[];
  col: number[];
  /** Cell index by row * width + col, or -1 where the board has a hole. */
  at: Int16Array;
  houses: House[];
  housesOf: number[][];
  peers: number[][];
  peerSet: Set<number>[];
  /** Region id used to draw thick borders. */
  box: number[];
  /** Cells that belong to a diagonal or window. */
  shaded: boolean[];
}

const isInt = (x: unknown, lo: number, hi: number) =>
  typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;

/** Guards against malformed specs arriving from storage or from another player. */
export function isValidSpec(s: unknown): s is LayoutSpec {
  if (!s || typeof s !== 'object') return false;
  const v = s as LayoutSpec;
  if (!isInt(v.n, 2, 16) || !isInt(v.boxW, 1, 16) || !isInt(v.boxH, 1, 16)) return false;
  if (!Array.isArray(v.grids) || v.grids.length < 1 || v.grids.length > 8) return false;
  if (!v.grids.every((g) => Array.isArray(g) && isInt(g[0], 0, 32) && isInt(g[1], 0, 32))) return false;
  if (v.regions) {
    if (v.grids.length !== 1 || !Array.isArray(v.regions) || v.regions.length !== v.n * v.n) return false;
    const count = new Array(v.n).fill(0);
    for (const r of v.regions) {
      if (!isInt(r, 0, v.n - 1)) return false;
      count[r]++;
    }
    return count.every((c) => c === v.n);
  }
  return v.boxW * v.boxH === v.n;
}

export function buildLayout(spec: LayoutSpec): Layout {
  const { n, boxW, boxH, grids } = spec;
  const height = Math.max(...grids.map((g) => g[0])) + n;
  const width = Math.max(...grids.map((g) => g[1])) + n;
  const at = new Int16Array(width * height).fill(-1);
  for (const [gr, gc] of grids)
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) at[(gr + r) * width + gc + c] = 0;

  const row: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < at.length; i++) {
    if (at[i] < 0) continue;
    at[i] = row.length;
    row.push(Math.floor(i / width));
    col.push(i % width);
  }
  const size = row.length;

  const houses: House[] = [];
  const seen = new Set<string>();
  const add = (kind: HouseKind, index: number, cells: number[]) => {
    const key = [...cells].sort((a, b) => a - b).join();
    if (seen.has(key)) return; // overlapping grids share boxes
    seen.add(key);
    houses.push({ kind, index, cells });
  };

  const box: number[] = new Array(size).fill(0);
  const shaded: boolean[] = new Array(size).fill(false);

  grids.forEach(([gr, gc], g) => {
    const cell = (r: number, c: number) => at[(gr + r) * width + gc + c];
    const range = [...Array(n).keys()];
    for (const i of range) add('row', g * n + i, range.map((j) => cell(i, j)));
    for (const i of range) add('column', g * n + i, range.map((j) => cell(j, i)));
    if (spec.regions) {
      const groups: number[][] = range.map(() => []);
      spec.regions.forEach((reg, i) => groups[reg].push(cell(Math.floor(i / n), i % n)));
      groups.forEach((cells, i) => {
        cells.forEach((c) => (box[c] = i));
        add('region', i, cells);
      });
    } else {
      const perRow = n / boxW;
      for (const i of range) {
        const r0 = Math.floor(i / perRow) * boxH;
        const c0 = (i % perRow) * boxW;
        const cells = range.map((j) => cell(r0 + Math.floor(j / boxW), c0 + (j % boxW)));
        const id = ((gr + r0) / boxH) * 1000 + (gc + c0) / boxW;
        cells.forEach((c) => (box[c] = id));
        add('box', g * n + i, cells);
      }
    }
    const extra = (kind: HouseKind, i: number, cells: number[]) => {
      cells.forEach((c) => (shaded[c] = true));
      add(kind, i, cells);
    };
    if (spec.diagonals) {
      extra('diagonal', 0, range.map((i) => cell(i, i)));
      extra('diagonal', 1, range.map((i) => cell(i, n - 1 - i)));
    }
    if (spec.windows) {
      let i = 0;
      for (let r = 1; r + boxH < n; r += boxH + 1)
        for (let c = 1; c + boxW < n; c += boxW + 1)
          extra('window', i++, range.map((j) => cell(r + Math.floor(j / boxW), c + (j % boxW))));
    }
  });

  const housesOf: number[][] = Array.from({ length: size }, () => []);
  houses.forEach((h, i) => h.cells.forEach((c) => housesOf[c].push(i)));
  const peerSet = housesOf.map((hs, c) => {
    const s = new Set<number>();
    for (const h of hs) for (const o of houses[h].cells) if (o !== c) s.add(o);
    return s;
  });
  return {
    spec, n, width, height, size, row, col, at, houses, housesOf,
    peers: peerSet.map((s) => [...s]), peerSet, box, shaded,
  };
}

/** Random irregular regions: start from boxes (or rows) and swap border cells, keeping regions connected. */
export function randomRegions(n: number, boxW: number, boxH: number, rng: Rng): number[] {
  const reg = Array.from({ length: n * n }, (_, i) => {
    const r = Math.floor(i / n);
    const c = i % n;
    return boxW * boxH === n ? Math.floor(r / boxH) * (n / boxW) + Math.floor(c / boxW) : r;
  });
  const nb = (i: number) => {
    const out: number[] = [];
    const c = i % n;
    if (i >= n) out.push(i - n);
    if (i < n * n - n) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  };
  const connected = (id: number) => {
    const start = reg.indexOf(id);
    const stack = [start];
    const vis = new Set(stack);
    while (stack.length) for (const o of nb(stack.pop()!)) if (reg[o] === id && !vis.has(o)) vis.add(o), stack.push(o);
    return vis.size === n;
  };
  let swaps = 0;
  for (let tries = 0; tries < n * n * 60 && swaps < n * 5; tries++) {
    const x = randInt(rng, n * n);
    const a = reg[x];
    const others = nb(x).map((o) => reg[o]).filter((o) => o !== a);
    if (!others.length) continue;
    const b = others[randInt(rng, others.length)];
    const back = reg.flatMap((r, i) => (r === b && nb(i).some((o) => reg[o] === a && o !== x) ? [i] : []));
    if (!back.length) continue;
    const y = back[randInt(rng, back.length)];
    reg[x] = b;
    reg[y] = a;
    if (connected(a) && connected(b)) swaps++;
    else (reg[x] = a), (reg[y] = b);
  }
  return reg;
}
