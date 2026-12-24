import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { t } from '../i18n';
import { glyph, type SymbolSet } from '../engine/variants';
import { OrnamentSprite } from './styles/christmas';
import { DOTA_HEROES } from './styles/dota';

const Style = createContext<SymbolSet>('digits');
export const useSymbols = () => useContext(Style);

/** Chooses how every value below it is shown. */
export const SymbolStyle = ({ set, children }: { set: SymbolSet; children: ComponentChildren }) => (
  <Style.Provider value={set}>{set === 'christmas' && <OrnamentSprite />}{children}</Style.Provider>
);

/** What a value is called in text and for screen readers. */
export const symbolName = (v: number, set: SymbolSet): string =>
  !v || set === 'digits' ? glyph(v) : set === 'christmas' ? t().ornaments[v - 1] : DOTA_HEROES[v - 1];

/** A value in the style of the current puzzle. */
export function Sym({ v }: { v: number }) {
  const set = useSymbols();
  if (set === 'digits') return <>{glyph(v)}</>;
  if (set === 'christmas') return <svg class="orn" aria-hidden="true"><use href={`#orn${v}`} /></svg>;
  // All heroes share one picture of 4×4 tiles.
  return <i class="orn dota" aria-hidden="true" style={{ '--x': (v - 1) % 4, '--y': Math.floor((v - 1) / 4) }} />;
}
