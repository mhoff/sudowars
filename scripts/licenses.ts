import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

export interface LicenseEntry { license: string; text: string; packages: string[] }

/** Part of the app through the service worker, though only installed as build tools. */
const FROM_BUILD_TOOLS = ['workbox-window', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies'];

/** Finds a package the way Node does: in the nearest node_modules folder going up. */
function locate(name: string, from: string): string | null {
  for (let dir = from; ; dir = dirname(dir)) {
    const hit = join(dir, 'node_modules', name);
    if (existsSync(join(hit, 'package.json'))) return hit;
    if (dir === dirname(dir)) return null;
  }
}

/** Every package that ships with the app, with packages sharing the same text listed together. */
export function collectLicenses(root: string): LicenseEntry[] {
  const read = (dir: string) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const seen = new Set<string>();
  const entries = new Map<string, LicenseEntry>();
  const visit = (name: string, from: string) => {
    if (name.startsWith('@types/')) return; // no code
    const dir = locate(name, from);
    if (!dir) throw new Error(`Cannot find ${name}, needed for the license list. Run npm install.`);
    if (seen.has(dir)) return;
    seen.add(dir);
    const pkg = read(dir);
    const files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f)).sort();
    const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name;
    // A few packages name their license without including its text.
    const text = files.map((f) => readFileSync(join(dir, f), 'utf8').trim()).join('\n\n')
      || `Published under the ${pkg.license} license${author ? ` by ${author.replace(/\s*[<(].*$/, '')}` : ''}. The package does not include a license text.`;
    const license = String(pkg.license ?? 'See text');
    const key = license + text;
    const entry = entries.get(key) ?? { license, text, packages: [] };
    entry.packages.push(`${pkg.name} ${pkg.version}`);
    entries.set(key, entry);
    for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dep, dir);
  };
  for (const name of [...Object.keys(read(root).dependencies), ...FROM_BUILD_TOOLS]) visit(name, root);
  for (const e of entries.values()) e.packages.sort();
  return [...entries.values()].sort((a, b) => a.packages[0].localeCompare(b.packages[0]));
}

/** Provides licenses.json, both in the build and on the development server. */
export function licenses(): Plugin {
  let root = '';
  const json = () => JSON.stringify(collectLicenses(root));
  return {
    name: 'licenses',
    configResolved: (c) => { root = c.root; },
    configureServer(server) {
      server.middlewares.use('/licenses.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(json());
      });
    },
    generateBundle() {
      // Workers are bundled separately and would add a second copy.
      if (this.environment.name === 'client') this.emitFile({ type: 'asset', fileName: 'licenses.json', source: json() });
    },
  };
}
