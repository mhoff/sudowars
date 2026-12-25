import { useEffect, useRef, useState } from 'preact/hooks';
import type { Layout } from '../engine/layout';
import type { BoardState } from '../game/board';
import { settings } from '../game/settings';

export interface Actions {
  value(cell: number, v: number): void;
  note(cell: number, v: number): void;
  undo(): void;
  redo(): void;
  hint?(): void;
  /** The player wants nothing highlighted any more. */
  cleared?(): void;
}

/** Selection, note mode and keyboard handling shared by solo and match screens. */
export function useBoardInput(L: Layout | null, board: BoardState, actions: Actions, enabled: boolean) {
  const [selected, select] = useState(-1);
  const [noteMode, setNoteMode] = useState(false);
  const [held, hold] = useState(0);
  /** Every tapped cell is erased until this is switched off. */
  const [erasing, setErasing] = useState(false);
  const digitFirst = settings.value.digitFirst;

  const clear = () => { select(-1); hold(0); setErasing(false); actions.cleared?.(); };
  useEffect(clear, [L]);
  useEffect(() => { if (!digitFirst) hold(0); }, [digitFirst]);

  const enter = (cell: number, v: number, asNote: boolean) => {
    if (!enabled || cell < 0 || board.givens[cell]) return;
    if (asNote) { if (!board.values[cell]) actions.note(cell, v); }
    else actions.value(cell, board.values[cell] === v ? 0 : v);
  };
  const eraseCell = (cell: number) => { if (enabled && cell >= 0 && !board.givens[cell]) actions.value(cell, 0); };
  /** Erases the selected cell. Without one, switches to erasing by tapping cells. */
  const erase = () => {
    if (!erasing && selected >= 0) return eraseCell(selected);
    hold(0);
    setErasing(!erasing);
  };
  const press = (v: number) => {
    setErasing(false);
    if (digitFirst) hold(held === v ? 0 : v);
    else enter(selected, v, noteMode);
  };
  /** -1 is a tap next to the board. */
  const tap = (cell: number) => {
    if (cell < 0) return clear();
    if (erasing) return eraseCell(cell);
    // With a digit in hand, a second tap takes the digit back out.
    if (cell === selected && !(digitFirst && held)) return clear();
    select(cell);
    if (digitFirst && held) enter(cell, held, noteMode);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!L || !enabled || (e.target as Element).closest?.('input, textarea, select, dialog')) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') (e.shiftKey ? actions.redo : actions.undo)();
      else if (key === 'y') actions.redo();
      else return;
      return e.preventDefault();
    }
    if (e.altKey) return;
    const arrow = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1] }[key];
    const digit = /^(Digit|Numpad)[1-9]$/.test(e.code) ? Number(e.code.at(-1))
      : /^[1-9]$/.test(key) ? Number(key)
      : /^[a-g]$/.test(key) ? key.charCodeAt(0) - 87 : 0;
    if (arrow) {
      setErasing(false);
      if (selected < 0) select(0);
      else {
        let r = L.row[selected];
        let c = L.col[selected];
        // Step over holes in boards made of several grids.
        for (;;) {
          r += arrow[0]; c += arrow[1];
          if (r < 0 || c < 0 || r >= L.height || c >= L.width) break;
          const next = L.at[r * L.width + c];
          if (next >= 0) { select(next); break; }
        }
      }
    } else if (digit && digit <= L.n) enter(selected, digit, noteMode !== e.shiftKey);
    else if (key === 'backspace' || key === 'delete' || key === '0') eraseCell(selected);
    else if (key === 'n' || (key === ' ' && !(e.target as Element).closest?.('.pad, header'))) setNoteMode(!noteMode);
    else if (key === 'h') actions.hint?.();
    else if (key === 'escape') clear();
    else return;
    e.preventDefault();
  };
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    const fn = (e: KeyboardEvent) => latest.current(e);
    addEventListener('keydown', fn);
    return () => removeEventListener('keydown', fn);
  }, []);

  return { selected, select, noteMode, setNoteMode, held, erasing, press, tap, erase, digit: held || (selected >= 0 ? board.values[selected] : 0) };
}
export type BoardInput = ReturnType<typeof useBoardInput>;
