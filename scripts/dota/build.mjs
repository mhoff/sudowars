// Renders the hero pictures into two sheets: full figures for the board, heads for notes.
// Run: npm run dota (needs Node 22.18 or newer; takes under a minute)
import { mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import sharp from 'sharp';
import { DOTA_HEROES } from '../../src/ui/styles/dota.ts';
import { MODELS } from './models.mjs';
import { render } from './render.mjs';

const COLUMNS = 4;
const SHEETS = [
  { file: 'dota', size: 192, view: (m) => ({ y: 1.14, size: 2.7 * (m.zoom ?? 1) }) },
  { file: 'dota-small', size: 64, view: (m) => ({ x: m.head[0], y: m.head[1], size: m.face ?? 1.05 }) },
];

if (isMainThread) {
  const draft = process.argv.includes('--draft');
  const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? fileURLToPath(new URL('../../src/ui/styles/', import.meta.url));
  mkdirSync(out, { recursive: true });
  const jobs = SHEETS.flatMap((s, sheet) => DOTA_HEROES.map((name, i) => ({ sheet, name, i, samples: draft ? 1 : 2 })));
  const tiles = SHEETS.map(() => []);
  const total = jobs.length;
  await new Promise((done, fail) => {
    let finished = 0;
    for (let n = Math.min(availableParallelism(), total); n > 0; n--) {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: true });
      const next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else void w.terminate(); };
      w.on('message', ({ sheet, i, data }) => {
        const { size } = SHEETS[sheet];
        tiles[sheet].push({ input: Buffer.from(data), raw: { width: size, height: size, channels: 4 }, left: (i % COLUMNS) * size, top: Math.floor(i / COLUMNS) * size });
        next();
        if (++finished === total) done();
      });
      w.on('error', fail);
      next();
    }
  });
  for (const [n, { file, size }] of SHEETS.entries()) {
    const rows = Math.ceil(DOTA_HEROES.length / COLUMNS);
    const info = await sharp({ create: { width: size * COLUMNS, height: size * rows, channels: 4, background: '#000' } })
      .composite(tiles[n]).removeAlpha().webp({ quality: 86, smartSubsample: true }).toFile(`${out}/${file}.webp`);
    console.log(`${file}.webp ${(info.size / 1024).toFixed(0)} kB`);
  }
} else if (workerData) {
  parentPort.on('message', ({ sheet, name, i, samples }) => {
    const { size, view } = SHEETS[sheet];
    const m = MODELS[name];
    parentPort.postMessage({ sheet, i, data: render(m, size, view(m), samples) });
  });
}
