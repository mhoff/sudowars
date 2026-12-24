import { beforeEach, describe, expect, it, vi } from 'vitest';

const { page, stored } = vi.hoisted(() => {
  const stored = new Map<string, string>();
  const page = { documentElement: { lang: '', dataset: {} as Record<string, string> }, querySelector: () => null };
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
  vi.stubGlobal('document', page);
  vi.stubGlobal('navigator', { languages: ['fr-CH', 'de-AT', 'en'] });
  return { page, stored };
});

import { SHAPES, symbolsOf } from '../src/engine/variants';
import { updateSettings } from '../src/game/settings';
import { DOTA_HEROES } from '../src/ui/styles/dota';
import { choiceFromQuery, choiceQuery } from '../src/ui/Picker';
import { errorText, language, LANGUAGES, list, percent, pickLanguage, t } from '../src/i18n';

beforeEach(() => updateSettings({ language: 'auto' }));

describe('choosing a language', () => {
  it('takes the first supported one, whatever the region', () => {
    expect(pickLanguage(['de-AT', 'en-US'])).toBe('de');
    expect(pickLanguage(['en-GB', 'de'])).toBe('en');
    expect(pickLanguage(['fr', 'DE'])).toBe('de');
  });
  it('falls back to English', () => {
    expect(pickLanguage(['fr', 'ja'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
    expect(pickLanguage(['constructor'])).toBe('en');
  });
  it('follows the device until the player chooses, and remembers the choice', () => {
    expect(language.value).toBe('de');
    updateSettings({ language: 'en' });
    expect(t().nav.settings).toBe('Settings');
    expect(page.documentElement.lang).toBe('en');
    expect(JSON.parse(stored.get('sudowars.v1.settings')!).language).toBe('en');
    updateSettings({ language: 'auto' });
    expect(t().nav.settings).toBe('Einstellungen');
    expect(page.documentElement.lang).toBe('de');
  });
  it('ignores a stored language that no longer exists', () => {
    updateSettings({ language: 'xx' as 'en' });
    expect(language.value).toBe('de');
  });
});

it('puts error codes into the reader’s language and leaves other messages alone', () => {
  expect(errorText('roomFull')).toBe('Dieser Raum ist voll.');
  expect(errorText('Some library message')).toBe('Some library message');
  expect(errorText('constructor')).toBe('constructor');
});

it('formats numbers and lists', () => {
  expect(percent(0.426)).toBe('43\u00a0%');
  expect(list(['Du', 'Anna'])).toBe('Du und Anna');
});

/** All texts by path. The compiler checks that none is missing; this finds empty and forgotten ones. */
const flat = (o: unknown, path = ''): [string, unknown][] =>
  typeof o === 'object' && o !== null ? Object.entries(o).flatMap(([k, v]) => flat(v, `${path}.${k}`)) : [[path, o]];

describe.each(Object.entries(LANGUAGES))('%s', (_, { messages }) => {
  it('has every text', () => {
    const texts = flat(messages);
    expect(texts.map(([p]) => p)).toEqual(flat(LANGUAGES.en.messages).map(([p]) => p));
    expect(texts.filter(([, v]) => v === '')).toEqual([]);
    expect(messages.ornaments.length).toBe(Math.max(...SHAPES.flatMap((s) => s.sizes.map((x) => x.n))));
    expect(new Set(messages.ornaments).size).toBe(messages.ornaments.length);
  });
  it('starts spoken button labels with the visible one', () => {
    const { pad } = messages;
    for (const k of ['undo', 'redo', 'fill', 'clear'] as const) expect(pad[`${k}Long`].startsWith(pad[k])).toBe(true);
  });
  it('builds hints for every house and size', () => {
    const { hint } = messages;
    const houses = ['row', 'column', 'box', 'region', 'diagonal', 'window'] as const;
    for (const h of houses) for (const x of [true, false]) {
      const texts = [hint.house('7', h, x), hint.cell('7', x), hint.naked('2 und 5', h, 2), hint.hidden('1, 2 und 5', h, 3), hint.turbot('7'), hint.wing('7', '1', '2'),
        hint.locked('7', h, null), ...houses.map((s) => hint.locked('7', h, s))];
      for (const text of texts) expect(text).not.toMatch(/undefined|null| {2}/);
    }
  });
});

describe('symbol sets', () => {
  it('has a hero for every value', () => {
    expect(new Set(DOTA_HEROES).size).toBe(Math.max(...SHAPES.flatMap((s) => s.sizes.map((x) => x.n))));
  });
  it('still understands games saved with the old Christmas switch', () => {
    expect(symbolsOf({ christmas: true })).toBe('christmas');
    expect(symbolsOf({ christmas: false })).toBe('digits');
    expect(symbolsOf({ christmas: true, symbols: 'digits' })).toBe('digits');
    expect(symbolsOf({ symbols: 'dota' })).toBe('dota');
    expect(symbolsOf({ symbols: 'unknown' as 'digits' })).toBe('digits');
  });
});

describe('puzzle links', () => {
  const read = (q: string) => choiceFromQuery(new URLSearchParams(q));
  it('restores every possible choice', () => {
    for (const { id, sizes } of SHAPES) for (const { n, difficulties } of sizes) for (const difficulty of difficulties) {
      const c = { shape: id, n, difficulty, symbols: 'dota' as const };
      expect(read(choiceQuery(c))).toMatchObject(c);
    }
  });
  it('repairs links that make no sense', () => {
    expect(read('')).toBeNull();
    expect(read('shape=circle&size=9')).toBeNull();
    expect(read('shape=samurai')).toMatchObject({ n: 9, difficulty: 'medium', symbols: 'digits' });
    expect(read('shape=classic&size=99&difficulty=insane&symbols=x')).toMatchObject({ n: 9, difficulty: 'extreme', symbols: 'digits' });
  });
});
