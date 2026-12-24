// Renders the PNG icons from public/icon.svg. Run with `npm run icons` after editing it.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const svg = await readFile('public/icon.svg', 'utf8');
const square = svg.replace(' rx="20"', '');
const render = (src, size) => sharp(Buffer.from(src), { density: 600 }).resize(size, size).png();

await render(svg, 192).toFile('public/icon-192.png');
await render(svg, 512).toFile('public/icon-512.png');
await render(square, 180).toFile('public/apple-touch-icon.png');
// Maskable icons may be cropped to a circle, so the artwork gets extra room.
await sharp(await render(square, 400).toBuffer())
  .extend({ top: 56, bottom: 56, left: 56, right: 56, background: '#15302f' })
  .toFile('public/icon-maskable-512.png');
