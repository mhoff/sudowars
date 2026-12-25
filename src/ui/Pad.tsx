import type { ComponentChildren } from 'preact';
import type { Layout } from '../engine/layout';
import { glyph } from '../engine/variants';
import { t } from '../i18n';
import { Icon } from './common';
import type { BoardInput } from './input';
import { Sym, symbolName, useSymbols } from './Symbols';

export function Pad(p: {
  L: Layout; input: BoardInput; disabled: boolean;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  /** Missing if the room does without filling and clearing. */
  onFill?: () => void; onClear?: () => void; hasNotes: boolean; onHint?: () => void; children?: ComponentChildren;
}) {
  const { L, input } = p;
  const symbols = useSymbols();
  const text = t().pad;
  return (
    <div class="pad">
      <div class="tools">
        <button type="button" class="tool" disabled={p.disabled || !p.canUndo} onClick={p.onUndo} title={text.undoLong} aria-label={text.undoLong}><Icon name="undo" />{text.undo}</button>
        <button type="button" class="tool" disabled={p.disabled || !p.canRedo} onClick={p.onRedo} title={text.redoLong} aria-label={text.redoLong}><Icon name="redo" />{text.redo}</button>
        <button type="button" class={input.erasing ? 'tool on' : 'tool'} aria-pressed={input.erasing} disabled={p.disabled} onClick={input.erase}><Icon name="erase" />{text.erase}</button>
        <button type="button" class={input.noteMode ? 'tool on' : 'tool'} aria-pressed={input.noteMode} disabled={p.disabled} onClick={() => input.setNoteMode(!input.noteMode)}><Icon name="pencil" />{text.notes}</button>
        {p.onFill && <button type="button" class="tool" disabled={p.disabled} onClick={p.onFill} title={text.fillLong} aria-label={text.fillLong}><Icon name="fill" />{text.fill}</button>}
        {p.onClear && <button type="button" class="tool" disabled={p.disabled || !p.hasNotes} onClick={p.onClear} title={text.clearLong} aria-label={text.clearLong}><Icon name="clear" />{text.clear}</button>}
        {p.onHint && <button type="button" class="tool" disabled={p.disabled} onClick={p.onHint}><Icon name="hint" />{text.hint}</button>}
      </div>
      <div class={input.noteMode ? 'digits noting' : 'digits'} style={{ '--cols': L.n <= 9 ? L.n : Math.ceil(L.n / 2), '--side': L.n <= 9 ? 3 : 4 }}>
        {Array.from({ length: L.n }, (_, i) => i + 1).map((v) => (
          <button key={v} type="button" class={input.held === v ? 'key on' : 'key'} disabled={p.disabled} aria-label={symbolName(v, symbols)} onClick={() => input.press(v)}>
            {symbols !== 'digits' && <kbd>{glyph(v)}</kbd>}
            <Sym v={v} />
          </button>
        ))}
        {p.children}
      </div>
    </div>
  );
}
