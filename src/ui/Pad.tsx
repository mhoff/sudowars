import type { ComponentChildren } from 'preact';
import type { Layout } from '../engine/layout';
import { glyph } from '../engine/variants';
import { Icon } from './common';
import type { BoardInput } from './input';
import { Sym, symbolName, useChristmas } from './Symbols';

export function Pad(p: {
  L: Layout; input: BoardInput; disabled: boolean;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  onFill: () => void; onClear: () => void; hasNotes: boolean; onHint?: () => void; children?: ComponentChildren;
}) {
  const { L, input } = p;
  const christmas = useChristmas();
  return (
    <div class="pad">
      <div class="tools">
        <button type="button" class="tool" disabled={p.disabled || !p.canUndo} onClick={p.onUndo}><Icon name="undo" />Undo</button>
        <button type="button" class="tool" disabled={p.disabled || !p.canRedo} onClick={p.onRedo}><Icon name="redo" />Redo</button>
        <button type="button" class="tool" disabled={p.disabled} onClick={input.erase}><Icon name="erase" />Erase</button>
        <button type="button" class={input.noteMode ? 'tool on' : 'tool'} aria-pressed={input.noteMode} disabled={p.disabled} onClick={() => input.setNoteMode(!input.noteMode)}><Icon name="pencil" />Notes</button>
        <button type="button" class="tool" disabled={p.disabled} onClick={p.onFill} title="Pencil in every possible digit"><Icon name="fill" />Fill</button>
        <button type="button" class="tool" disabled={p.disabled || !p.hasNotes} onClick={p.onClear} title="Erase all notes" aria-label="Clear: erase all notes"><Icon name="clear" />Clear</button>
        {p.onHint && <button type="button" class="tool" disabled={p.disabled} onClick={p.onHint}><Icon name="hint" />Hint</button>}
      </div>
      <div class={input.noteMode ? 'digits noting' : 'digits'} style={{ '--cols': L.n <= 9 ? L.n : Math.ceil(L.n / 2), '--side': L.n <= 9 ? 3 : 4 }}>
        {Array.from({ length: L.n }, (_, i) => i + 1).map((v) => (
          <button key={v} type="button" class={input.held === v ? 'key on' : 'key'} disabled={p.disabled} aria-label={symbolName(v, christmas)} onClick={() => input.press(v)}>
            {christmas && <kbd>{glyph(v)}</kbd>}
            <Sym v={v} />
          </button>
        ))}
        {p.children}
      </div>
    </div>
  );
}
