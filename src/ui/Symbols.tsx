import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { glyph } from '../engine/variants';

/**
 * Christmas style: one ornament per digit, on a 24×24 canvas. Each differs in
 * outline as well as colour, so they stay apart in tiny notes and for
 * colour-blind players. Outlines use the text colour to work in both themes.
 */
const RED = '#d8332a';
const GREEN = '#2c9150';
const GOLD = '#f2b632';
const SNOW = '#f7fbff';
const BROWN = '#b5713a';

const ORNAMENTS: [name: string, art: ComponentChildren][] = [
  ['Star', <path fill={GOLD} d="M12 1.5l3.2 6.9 7.5.9-5.5 5.2 1.4 7.5L12 18.3l-6.6 3.7 1.4-7.5L1.3 9.3l7.5-.9z" />],
  ['Tree', <><path fill={BROWN} d="M10 18h4v4.5h-4z" /><path fill={GREEN} d="M12 1.5l5 6.5h-2.5l4 5H16l5 6H3l5-6H5.5l4-5H7z" /></>],
  ['Bauble', <><path fill={GOLD} d="M9.5 2.5h5v4h-5z" /><circle fill={RED} cx="12" cy="14" r="8.5" /><path fill="none" stroke={SNOW} stroke-width="2.5" d="M4.5 14q3.75-4 7.5 0t7.5 0" /></>],
  ['Candy cane', <><path fill="none" stroke-width="6.5" stroke-linecap="round" d="M8 20V9a5 5 0 0 1 10 0v1.5" /><path fill="none" stroke={SNOW} stroke-width="4.5" stroke-linecap="round" d="M8 20V9a5 5 0 0 1 10 0v1.5" /><path fill="none" stroke={RED} stroke-width="4.5" stroke-dasharray="3 3" d="M8 21V9a5 5 0 0 1 10 0v2" /></>],
  ['Snowflake', <path fill="none" stroke="#2f9fd8" stroke-width="2.2" stroke-linecap="round" d="M12 1.5v21M2.9 6.75l18.2 10.5M21.1 6.75L2.9 17.25M8.8 3.5L12 6.5l3.2-3M8.8 20.5l3.2-3 3.2 3M2.8 11l4.2-1.3L6 5.4M21.2 13L17 14.3l1 4.3M21.2 11L17 9.7l1-4.3M2.8 13L7 14.3l-1 4.3" />],
  ['Gift', <><path fill="#8a4bc9" d="M3.5 11.5h17v11h-17zM2 7h20v4.5H2z" /><path fill={GOLD} d="M10 7h4v15.5h-4z" /><path fill={GOLD} d="M12 7C8 7 5 5.5 6 3s5-1 6 4c1-5 5-6.5 6-4s-2 4-6 4z" /></>],
  ['Bell', <><circle fill={BROWN} cx="12" cy="20" r="2.5" /><path fill="#f08a24" d="M12 2c5 0 6.5 4 6.5 8.5 0 4 1 5.5 3 7.5h-19c2-2 3-3.5 3-7.5C5.5 6 7 2 12 2z" /></>],
  ['Snowman', <><circle fill={SNOW} cx="12" cy="16.5" r="6.3" /><circle fill={SNOW} cx="12" cy="8.5" r="4.2" /><path fill="#33475b" d="M8.5 1h7v3.5H18V6H6V4.5h2.5z" /><path fill={RED} d="M7.7 10.7h8.6v2.2H7.7z" /></>],
  ['Candle', <><path fill="#ffd84d" d="M12 .8c3 3.2 3.5 7-0 7s-3-3.8 0-7z" /><path fill="#e85a9b" d="M8.5 8.5h7V20h-7z" /><path fill={GOLD} d="M4 19h16l-2 4H6z" /></>],
  ['Stocking', <><path fill={RED} d="M7.5 5h9.5v9c0 5-5 8.5-10.5 8.5-4.5 0-5-5-1-6 1.5-.5 2-1.5 2-3z" /><path fill={SNOW} d="M6 1.5h12.5V7H6z" /></>],
  ['Gingerbread man', <><path fill={BROWN} d="M12 1.2a4.3 4.3 0 0 1 3.3 7h4.2a2.4 2.4 0 0 1 0 4.8H16l2.5 6.5a2.3 2.3 0 0 1-4.3 1.7L12 17l-2.2 4.2a2.3 2.3 0 0 1-4.3-1.7L8 13H4.5a2.4 2.4 0 0 1 0-4.8h4.2a4.3 4.3 0 0 1 3.3-7z" /><path fill="none" stroke={SNOW} stroke-width="1.7" stroke-linecap="round" d="M10.3 5h.01M13.7 5h.01M12 10.5h.01M12 13.5h.01" /></>],
  ['Holly', <><path fill={GREEN} d="M12 14C8 15 6.5 13 5.5 13.5 5 11.5 2.5 11 1 8.5c2.5.5 3-1 5-1S8 5.5 9.5 6C9.5 8.5 12.5 10 12 14zM12 14c4 1 5.5-1 6.5-.5.5-2 3-2.5 4.5-5-2.5.5-3-1-5-1S16 5.5 14.5 6c0 2.5-3 4-2.5 8z" /><g fill={RED}><circle cx="8.5" cy="16" r="3" /><circle cx="15.5" cy="16" r="3" /><circle cx="12" cy="20" r="3" /></g></>],
  ['Mitten', <><path fill="#3a72d8" d="M7 17V8a5.5 5.5 0 0 1 11 0v9zM7 14.5c-3 0-5.5-2.5-5.5-5 0-2.3 3-2.5 3.8-.5L7 11z" /><path fill={SNOW} d="M5.5 16.5h14v5.5h-14z" /></>],
  ['Santa hat', <><path fill={RED} d="M3.5 17C4 8 9 2.5 14 3c4 .5 6.5 4 7 8l-3 1c-.5-1.5-1-2-2-2.5 1.5 2.5 2.5 5 2.5 7.5z" /><circle fill={SNOW} cx="20" cy="13" r="2.8" /><path fill={SNOW} d="M2 16.5h18v5H2z" /></>],
  ['Reindeer', <><path fill="none" stroke-width="1.8" stroke-linecap="round" d="M8.5 9L4.5 1.5M6.5 5.5L2 5M15.5 9l4-7.5M17.5 5.5L22 5" /><path fill={BROWN} d="M12 7c3 0 4.5 1 5 2.5l4-.5c0 3-2 4-4 4 0 5-1.5 9.5-5 9.5S7 18 7 13c-2 0-4-1-4-4l4 .5C7.5 8 9 7 12 7z" /><circle fill={RED} cx="12" cy="18.5" r="3" /></>],
  ['Wreath', <><circle fill="none" stroke-width="7" cx="12" cy="11" r="7.3" /><circle fill="none" stroke={GREEN} stroke-width="5.4" cx="12" cy="11" r="7.3" /><g fill={GOLD} stroke="none"><circle cx="12" cy="3.7" r="1.4" /><circle cx="4.7" cy="11" r="1.4" /><circle cx="19.3" cy="11" r="1.4" /></g><path fill={RED} d="M12 18.5l-6-3.5v7.5zM12 18.5l6-3.5v7.5z" /></>],
];

/** Defined once per page; every cell and note only refers to it. */
const OrnamentSprite = () => (
  <svg class="sprite" aria-hidden="true">
    {ORNAMENTS.map(([name, art], i) => (
      <symbol key={name} id={`orn${i + 1}`} viewBox="-1 -1 26 26">
        <g stroke="currentColor" stroke-width=".9" stroke-linejoin="round">{art}</g>
      </symbol>
    ))}
  </svg>
);

const Style = createContext(false);
export const useChristmas = () => useContext(Style);

/** Chooses how every value below it is shown. */
export const SymbolStyle = ({ christmas, children }: { christmas: boolean; children: ComponentChildren }) => (
  <Style.Provider value={christmas}>{christmas && <OrnamentSprite />}{children}</Style.Provider>
);

/** What a value is called in text and for screen readers. */
export const symbolName = (v: number, christmas: boolean) => (v && christmas ? ORNAMENTS[v - 1][0] : glyph(v));

/** A value in the style of the current puzzle. */
export const Sym = ({ v }: { v: number }) =>
  useChristmas() ? <svg class="orn" aria-hidden="true"><use href={`#orn${v}`} /></svg> : <>{glyph(v)}</>;
