import { useMemo } from 'preact/hooks';
import { buildLayout, type Layout } from '../engine/layout';
import { makeRng } from '../engine/rng';
import { makeSpec, shapeById, SHAPES, symbolsOf, SYMBOL_SETS, type Difficulty, type ShapeId, type SymbolChoice, type SymbolSet } from '../engine/variants';
import { t } from '../i18n';
import { capital, Segmented } from './common';
import { Lines } from './Lines';
import { Sym, SymbolStyle } from './Symbols';

export interface Choice extends SymbolChoice { shape: ShapeId; n: number; difficulty: Difficulty }

const thumbs = new Map<string, Layout>();
export function thumbLayout(shape: ShapeId, n: number): Layout {
  const key = shape + n;
  if (!thumbs.has(key)) thumbs.set(key, buildLayout(makeSpec(shape, n, makeRng('thumb'))));
  return thumbs.get(key)!;
}

/** Keeps size and difficulty valid when the shape changes. */
export function normalise(c: Choice): Choice {
  const sizes = shapeById(c.shape)!.sizes;
  const size = sizes.find((s) => s.n === c.n) ?? sizes.find((s) => s.n === 9) ?? sizes[0];
  return { symbols: symbolsOf(c), shape: c.shape, n: size.n, difficulty: size.difficulties.includes(c.difficulty) ? c.difficulty : size.difficulties.at(-1)! };
}

const sizeLabel = (shape: ShapeId, n: number) => { const g = shapeById(shape)?.grids; return g ? t().puzzle.grids(g) : `${n}×${n}`; };

/** A choice as it appears in the address of the start page, so it can be shared as a link. */
export const choiceQuery = (c: Choice): string =>
  new URLSearchParams({ shape: c.shape, size: String(c.n), difficulty: c.difficulty, symbols: symbolsOf(c) }).toString();

/** Null without a known shape. Anything else that is missing or impossible is replaced by something close. */
export function choiceFromQuery(q: URLSearchParams): Choice | null {
  const shape = shapeById(q.get('shape') ?? '');
  if (!shape) return null;
  return normalise({
    shape: shape.id, n: Number(q.get('size')), difficulty: (q.get('difficulty') ?? 'medium') as Difficulty, symbols: (q.get('symbols') ?? 'digits') as SymbolSet,
  });
}

export function describe(c: Choice): string {
  const symbols = symbolsOf(c);
  return `${t().shapes[c.shape]?.name} ${sizeLabel(c.shape, c.n)}, ${t().difficulties[c.difficulty]}${symbols === 'digits' ? '' : `, ${t().puzzle.styles[symbols]}`}`;
}

export function PuzzlePicker({ value, onChange }: { value: Choice; onChange: (c: Choice) => void }) {
  const shape = shapeById(value.shape)!;
  const size = shape.sizes.find((s) => s.n === value.n)!;
  const symbols = symbolsOf(value);
  const cards = useMemo(() => SHAPES.map((s) => ({ s, L: thumbLayout(s.id, s.sizes.some((x) => x.n === 9) ? 9 : s.sizes[0].n) })), []);
  const set = (patch: Partial<Choice>) => onChange(normalise({ ...value, ...patch }));
  return (
    <div class="picker">
      <fieldset class="shapes">
        <legend>{t().puzzle.shape}</legend>
        <div>
          {cards.map(({ s, L }) => (
            <label key={s.id} class={s.id === value.shape ? 'on' : ''}>
              <input type="radio" name="shape" checked={s.id === value.shape} onChange={() => set({ shape: s.id })} />
              <Lines L={L} thumb />
              {t().shapes[s.id].name}
            </label>
          ))}
        </div>
      </fieldset>
      <p class="rule">{t().shapes[shape.id].rule}</p>
      {shape.sizes.length > 1 && <Segmented label={t().puzzle.size} value={value.n} options={shape.sizes.map((s) => ({ value: s.n, label: sizeLabel(shape.id, s.n) }))} onChange={(n) => set({ n })} />}
      <Segmented label={t().puzzle.difficulty} value={value.difficulty} options={size.difficulties.map((d) => ({ value: d, label: capital(t().difficulties[d]) }))} onChange={(difficulty) => set({ difficulty })} />
      <Segmented label={t().puzzle.symbols} value={symbols} options={SYMBOL_SETS.map((s) => ({ value: s, label: t().puzzle.symbolSets[s] }))} onChange={(s) => set({ symbols: s })} />
      {symbols !== 'digits' && <SymbolStyle set={symbols}><div class="orn-row">{Array.from({ length: value.n }, (_, i) => <Sym key={i} v={i + 1} />)}</div></SymbolStyle>}
    </div>
  );
}
