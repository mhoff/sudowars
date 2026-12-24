import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themeFromUrl } from '../src/game/themes';

it('reads the theme from either part of the address', () => {
  const read = (rest: string) => themeFromUrl(new URL('https://example.org/' + rest));
  expect(read('?theme=black-pink')).toBe('black-pink');
  expect(read('?theme=black-blue#/settings')).toBe('black-blue');
  expect(read('#/?shape=classic&theme=dark')).toBe('dark');
  expect(read('?theme=auto')).toBe('auto');
  for (const none of ['', '#/settings', '?theme=', '?theme=plaid', '?theme=pink#/x']) expect(read(none)).toBeNull();
});

// Contrast as defined by WCAG 2.
const lum = (hex: string) => {
  const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex;
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
/** The variables a theme ends up with, later rules winning. */
const colours = (theme: string) => {
  const out: Record<string, string> = {};
  for (const [, selector, body] of css.matchAll(/^(:root[^{]*)\{([^}]*)\}/gm))
    if (selector.trim() === ':root' || selector.includes(`'${theme}'`))
      for (const [, name, value] of body.matchAll(/--([\w-]+): (#\w+)/g)) out[name] = value;
  return out;
};

describe.each(['light', 'dark', 'black-blue', 'black-pink'])('%s', (theme) => {
  it('is readable', () => {
    const c = colours(theme);
    const pairs = [['ink', 'bg'], ['ink', 'paper'], ['muted', 'bg'], ['muted', 'paper'], ['accent', 'bg'], ['accent', 'paper'], ['accent', 'peer'], ['on-accent', 'accent'], ['bad', 'bad-bg'], ['bad', 'bg']];
    for (const [a, b] of pairs) expect(contrast(c[a], c[b]), `${a} on ${b}`).toBeGreaterThanOrEqual(4.5);
  });
});
