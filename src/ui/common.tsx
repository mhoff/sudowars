import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';

export function formatTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0');
  return `${h ? h + ':' : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
}

export const Code = ({ children }: { children: string }) => <span class="code">{children}</span>;

export const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Re-renders the caller on an interval while `on` is true. */
export function useTick(ms: number, on = true): void {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms, on]);
}

const PATHS = {
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12',
  redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0 0 12',
  pencil: 'M4 20l1-5L16 4l4 4L9 19z',
  erase: 'M8 19h12M5 13l8-8 6 6-8 8H8z',
  hint: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2z',
  fill: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h6M17 14v6',
  clear: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14.5 14.5l5 5M19.5 14.5l-5 5',
  invite: 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 20c0-4 3-6 7-6 1.5 0 3 .3 4 1M18 14v7M14.5 17.5h7',
  /* A phone that shines. */
  awake: 'M9.5 5h5a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 17.5v-11A1.5 1.5 0 0 1 9.5 5zM12 1v.5M12 22.5v.5M2 12h2M20 12h2M3.5 5l1.5 1M20.5 5l-1.5 1M3.5 19l1.5-1M20.5 19l-1.5-1',
  pause: 'M8 5v14M16 5v14',
  play: 'M8 5l11 7-11 7z',
  back: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2',
  install: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  share: 'M8.5 10.7l7-4M8.5 13.3l7 4M6 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM18 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM18 16a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
} as const;

export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg class="icon" viewBox={name === 'undo' || name === 'redo' ? '0 3 24 24' : '0 0 24 24'} aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export function Segmented<T extends string | number>(p: {
  label: string; hint?: string; value: T; options: { value: T; label: ComponentChildren; lang?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset class="segmented">
      <legend>{p.label}</legend>
      <div>
        {p.options.map((o) => (
          <label key={o.value} lang={o.lang} class={o.value === p.value ? 'on' : ''}>
            <input type="radio" name={p.label} checked={o.value === p.value} onChange={() => p.onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      {p.hint && <small>{p.hint}</small>}
    </fieldset>
  );
}

export const Toggle = (p: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label class="toggle">
    <span>{p.label}{p.hint && <small>{p.hint}</small>}</span>
    <input type="checkbox" role="switch" checked={p.checked} onChange={(e) => p.onChange(e.currentTarget.checked)} />
  </label>
);

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  // The clipboard API is missing on plain HTTP, e.g. when playing over the local network.
  const el = document.createElement('textarea');
  el.value = text;
  el.style.cssText = 'position:fixed;opacity:0';
  document.body.append(el);
  el.select();
  const ok = document.execCommand('copy');
  el.remove();
  if (!ok) throw new Error();
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, set] = useState<'copied' | 'copyFailed' | null>(null);
  const copy = async () => {
    try { await copyText(text); set('copied'); }
    catch { set('copyFailed'); }
    setTimeout(() => set(null), 1800);
  };
  return <button type="button" class="btn" onClick={copy}><span aria-live="polite">{state ? t().common[state] : label}</span></button>;
}

/** Opens the device's share menu, or copies the link where there is none. */
export function ShareButton({ link, text }: { link: () => string; text: string }) {
  const [state, set] = useState<'copied' | 'copyFailed' | null>(null);
  const share = async () => {
    const url = link();
    if (navigator.share) {
      try { return await navigator.share({ title: 'Sudowars', text, url }); }
      catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return; } // closed by the user
    }
    set(await copyText(url).then(() => 'copied' as const, () => 'copyFailed' as const));
    setTimeout(() => set(null), 1800);
  };
  return <button type="button" class="btn quiet with-icon" onClick={share}><Icon name="share" /><span aria-live="polite">{state ? t().common[state] : t().common.share}</span></button>;
}

// ---- Confirmation ---------------------------------------------------------

export interface Action { label: string; hint?: string; primary?: boolean; run: () => void }
const question = signal<{ title: string; body: string; actions: Action[] } | null>(null);
export const ask = (title: string, body: string, actions: Action[]) => (question.value = { title, body, actions });
export const confirmThen = (title: string, body: string, label: string, run: () => void) => ask(title, body, [{ label, run, primary: true }]);

export function ConfirmDialog() {
  const q = question.value;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (q && !ref.current?.open) ref.current?.showModal(); }, [q]);
  if (!q) return null;
  const close = () => (question.value = null);
  const cancel = <button type="button" class="btn" onClick={close}>{t().common.cancel}</button>;
  const several = q.actions.length > 1;
  return (
    <dialog ref={ref} onClose={close} aria-labelledby="ask">
      <h2 id="ask">{q.title}</h2>
      {q.body && <p>{q.body}</p>}
      <div class={several ? 'choices' : 'row end'}>
        {!several && cancel}
        {q.actions.map((a) => (
          <button key={a.label} type="button" class={a.primary ? 'btn primary' : 'btn'} onClick={() => { close(); a.run(); }}>
            {a.label}{a.hint && <small>{a.hint}</small>}
          </button>
        ))}
        {several && cancel}
      </div>
    </dialog>
  );
}

/** Heading of a page below one of the menu tabs. The arrow sits where it does in a game. */
export const BackTitle = ({ label, onBack, children }: { label: string; onBack: () => void; children: ComponentChildren }) => (
  <div class="back-title">
    <button type="button" class="btn icon-only quiet" aria-label={label} onClick={onBack}><Icon name="back" /></button>
    <h2>{children}</h2>
  </div>
);

export const Overlay = ({ children }: { children: ComponentChildren }) => <div class="overlay"><div>{children}</div></div>;
