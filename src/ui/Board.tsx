import { memo } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Layout } from '../engine/layout';
import { bit } from '../engine/solver';
import { t } from '../i18n';
import { Icon } from './common';
import { Lines } from './Lines';
import { Sym, symbolName, useSymbols } from './Symbols';

export interface BoardProps {
  L: Layout;
  givens: number[];
  values: number[];
  notes: number[];
  selected: number;
  /** Digit to highlight across the board. */
  digit: number;
  bad: Set<number>;
  /** With -1 for a tap next to the cells. */
  onTap: (cell: number) => void;
  owners?: number[];
  /** Cell to slot of the teammate looking at it. */
  watchers?: Map<number, number>;
  pending?: Record<number, number>;
  flash?: { kind: string; cell: number; by: number; id: number } | null;
  area?: number[];
  /** Cells to outline, brought into view if the board is zoomed in. */
  clue?: number[];
  /** Notes to strike out, as a bitmask per cell. */
  strike?: Map<number, number>;
  /** Notes to show as outdated. */
  outdated?: Map<number, number>;
}

interface CellProps {
  i: number; row: number; col: number; n: number;
  value: number; note: number; digit: number; strike: number; outdated: number;
  cls: string; owner: number; watcher: number; tab: boolean; flash: number;
}

const Cell = memo(function Cell(p: CellProps) {
  const symbols = useSymbols();
  const names = (mask: number) => [...Array(p.n).keys()].filter((k) => mask & (1 << k)).map((k) => symbolName(k + 1, symbols)).join(', ');
  const marks = p.value ? '' : names(p.note & ~p.outdated);
  const text = t().board;
  const content = [
    p.value ? symbolName(p.value, symbols) : marks ? text.notes(marks) : text.empty,
    p.cls.includes('given') && text.given, p.cls.includes('bad') && text.conflict, p.cls.includes('clue') && text.clue,
    p.strike | p.outdated && text.strike(names(p.strike | p.outdated)),
  ].filter(Boolean).join(', ');
  return (
    <button
      type="button" data-i={p.i} tabIndex={p.tab ? 0 : -1} class={p.cls}
      style={{ gridArea: `${p.row + 1} / ${p.col + 1}`, ...(p.owner ? { '--own': `var(--p${p.owner})` } : {}), ...(p.watcher ? { '--watch': `var(--p${p.watcher})` } : {}) }}
      aria-label={text.cell(p.row + 1, p.col + 1, content)}
    >
      {p.flash > 0 && <i key={p.flash} class="burst" />}
      {p.value ? <span class="digit"><Sym v={p.value} /></span> : p.note ? (
        <span class="notes">
          {[...Array(p.n).keys()].map((k) => (
            <span key={k} class={p.strike & (1 << k) ? 'gone' : p.outdated & (1 << k) ? 'out' : p.digit === k + 1 ? 'hot' : ''}>{p.note & (1 << k) ? <Sym v={k + 1} /> : ''}</span>
          ))}
        </span>
      ) : null}
    </button>
  );
});

const COMFORTABLE = 30;

export function Board(p: BoardProps) {
  const { L } = p;
  const frame = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  const [zoom, setZoom] = useState(0);

  useLayoutEffect(() => {
    const el = frame.current!;
    const measure = () => setFit(Math.min((el.clientWidth - 8) / L.width, (el.clientHeight - 8) / L.height, 72));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [L]);

  // Large boards open zoomed in on small screens, then follow the player's choice.
  const auto = fit && fit < 22 ? COMFORTABLE / fit : 1;
  const scale = zoom || auto;
  const cell = Math.max(8, Math.floor(fit * scale * 2) / 2);
  const step = (f: number) => setZoom(Math.min(4, Math.max(1, scale * f)));

  // Keep the keyboard selection in view and focused when the board has focus.
  useEffect(() => {
    const el = frame.current?.querySelector<HTMLElement>(`[data-i="${p.selected}"]`);
    const focused = document.activeElement;
    // Nothing selected should also mean no focus ring. Arrow keys still work from here.
    if (!el && focused instanceof HTMLElement && frame.current?.contains(focused)) focused.blur();
    if (!el) return;
    if (frame.current!.contains(document.activeElement)) el.focus({ preventScroll: true });
    if (scale > 1) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [p.selected]);

  useEffect(() => {
    if (scale > 1 && p.clue?.length) frame.current?.querySelector(`[data-i="${p.clue[0]}"]`)?.scrollIntoView({ block: 'center', inline: 'center' });
  }, [p.clue]);

  const peers = p.selected >= 0 ? L.peerSet[p.selected] : undefined;
  const area = p.area && new Set(p.area);

  return (
    <div class="board-wrap">
      <div class={scale > 1.01 ? 'board-frame zoomed' : 'board-frame'} ref={frame}
        onClick={(e) => p.onTap(Number((e.target as Element).closest<HTMLElement>('[data-i]')?.dataset.i ?? -1))}>
        <div
          class="board"
          style={{ '--cell': cell + 'px', '--k': Math.ceil(Math.sqrt(L.n)), gridTemplateColumns: `repeat(${L.width}, var(--cell))`, gridTemplateRows: `repeat(${L.height}, var(--cell))` }}
        >
          {L.row.map((row, i) => {
            const pend = p.pending?.[i] ?? 0;
            const value = p.values[i] || pend;
            const owner = p.owners?.[i] ?? 0;
            const watcher = p.watchers?.get(i) ?? 0;
            const cls = ['cell',
              p.givens[i] ? 'given' : '', L.shaded[i] ? 'shaded' : '', owner ? 'owned' : '', watcher ? 'watched' : '', pend ? 'pend' : '',
              peers?.has(i) ? 'peer' : '', area?.has(i) ? 'area' : '', p.clue?.includes(i) ? 'clue' : '',
              p.digit && value === p.digit ? 'same' : '', p.bad.has(i) ? 'bad' : '', i === p.selected ? 'sel' : '',
            ].filter(Boolean).join(' ');
            return (
              <Cell
                key={i} i={i} row={row} col={L.col[i]} n={L.n} value={value} note={p.notes[i]} cls={cls} owner={owner} watcher={watcher}
                digit={p.digit && p.notes[i] & bit(p.digit) ? p.digit : 0}
                strike={p.strike?.get(i) ?? 0}
                outdated={p.outdated?.get(i) ?? 0}
                tab={i === (p.selected < 0 ? 0 : p.selected)}
                flash={p.flash?.cell === i ? p.flash.id : 0}
              />
            );
          })}
          <Lines L={L} />
        </div>
      </div>
      {fit > 0 && fit < 34 && (
        <div class="zoom">
          <button type="button" class="btn icon-only" aria-label={t().board.zoomOut} disabled={scale <= 1} onClick={() => step(1 / 1.4)}><Icon name="minus" /></button>
          <button type="button" class="btn icon-only" aria-label={t().board.zoomIn} disabled={scale >= 4} onClick={() => step(1.4)}><Icon name="plus" /></button>
        </div>
      )}
    </div>
  );
}
