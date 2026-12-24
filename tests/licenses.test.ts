import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { collectLicenses } from '../scripts/licenses';

it('lists every direct dependency and only licenses that allow use in an MIT app', () => {
  const list = collectLicenses(process.cwd());
  const names = list.flatMap((e) => e.packages.map((p) => p.slice(0, p.lastIndexOf(' '))));
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(names).toEqual(expect.arrayContaining(Object.keys(dependencies)));
  expect(new Set(names).size).toBeGreaterThan(20);
  const allowed = new Set(['MIT', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'OFL-1.1']);
  expect(list.filter((e) => !allowed.has(e.license)).map((e) => [e.license, e.packages])).toEqual([]);
  expect(list.every((e) => e.text.length > 40)).toBe(true);
});
