import { useEffect, useRef, useState } from 'preact/hooks';
import { settings, updateBroker, updateSettings, type BrokerConfig } from '../game/settings';
import { messageOf } from '../errors';
import { errorText, t } from '../i18n';
import { brokerFromInvite, BROKERS } from '../net/brokers';
import { answerInvite } from '../net/manual';
import { Code, CopyButton } from './common';
import { Qr, ScanButton } from './Qr';
import { go, route } from './router';
import { enterRoom, returnIfMine, withoutRoom } from './leaving';
import { hostRoom, joinLink } from './session';
import { ReturnToRoom } from './ReturnToRoom';

const NameField = () => (
  <label class="field">{t().multi.yourName}
    <input type="text" maxLength={20} autocomplete="nickname" value={settings.value.name} placeholder={t().multi.namePlaceholder} onInput={(e) => updateSettings({ name: e.currentTarget.value })} />
  </label>
);

export function Multi() {
  const cfg = settings.value.broker;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const manual = cfg.kind === 'manual';
  const open = async () => {
    setBusy(true);
    setError('');
    try { await hostRoom(cfg); go('room'); }
    catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (
    <main class="page narrow">
      <ReturnToRoom />
      <section>
        <h2>{t().multi.title}</h2>
        <NameField />
        <label class="field">{t().multi.connectThrough}
          <select value={cfg.kind} onChange={(e) => updateBroker({ kind: e.currentTarget.value as BrokerConfig['kind'] })}>
            {BROKERS.map((b) => <option key={b} value={b}>{t().brokers[b].name}</option>)}
          </select>
          <small>{t().brokers[cfg.kind].about} <a href="#/settings?servers">{t().multi.serverSettings}</a></small>
        </label>
      </section>
      <section class="card">
        <h3>{t().multi.openTitle}</h3>
        <p>{t().multi.openBody}</p>
        <button type="button" class="btn primary big" disabled={busy} onClick={() => void withoutRoom(open)}>{busy ? t().multi.opening : t().multi.open}</button>
        {error && <p class="error" role="alert">{errorText(error)}</p>}
      </section>
      {manual ? <AnswerInvite offer="" /> : (
        <form class="card" onSubmit={(e) => { e.preventDefault(); void enterRoom(cfg, clean); }}>
          <h3>{t().multi.joinTitle}</h3>
          <p>{t().multi.joinBody}</p>
          <div class="row">
            <input type="text" class="code-input" aria-label={t().multi.roomCode} placeholder={t().multi.roomCode} value={code} maxLength={8} autocapitalize="characters" autocomplete="off" spellcheck={false} onInput={(e) => setCode(e.currentTarget.value)} />
            <button type="submit" class="btn primary" disabled={clean.length !== 6}>{t().multi.join}</button>
          </div>
        </form>
      )}
    </main>
  );
}

/** Landing page for invite links. Waits for a click, since joining reveals this device's address to the broker and host. */
export function Join() {
  const q = route.value.query;
  // The host's own link, or an invite opened again, leads straight back.
  useEffect(() => { const code = q.get('room')?.toUpperCase(); if (code) void returnIfMine(code, true); }, [q]);
  if (q.get('via') === 'manual') return <main class="page narrow"><section><h2>{t().multi.invited}</h2><NameField /></section><AnswerInvite offer={q.get('offer') ?? ''} /></main>;
  const cfg = brokerFromInvite(q, settings.value.broker);
  const code = (q.get('room') ?? '').toUpperCase();
  const custom = cfg.kind === 'peerjs' ? [cfg.peerServer].filter(Boolean) : cfg.kind in cfg.relays ? cfg.relays[cfg.kind as 'nostr'] : [];
  if (!/^[A-Z0-9]{6}$/.test(code)) return <main class="page narrow"><h2>{t().multi.incomplete}</h2><p>{t().multi.incompleteBody}</p><a class="btn" href="#/multi">{t().multi.enterCode}</a></main>;
  return (
    <main class="page narrow">
      <section>
        <h2>{t().multi.joinRoom(<Code>{code}</Code>)}</h2>
        <NameField />
        <p class="muted">{t().multi.connectsThrough(t().brokers[cfg.kind].name, custom.join(', '))}</p>
        <button type="button" class="btn primary big" onClick={() => { void enterRoom(cfg, code, true); }}>{t().multi.join}</button>
      </section>
    </main>
  );
}

function AnswerInvite({ offer }: { offer: string }) {
  const [input, setInput] = useState(offer);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const cancel = useRef<(() => void) | null>(null);
  const joined = useRef(false);
  useEffect(() => () => { if (!joined.current) cancel.current?.(); }, []);
  const answer = async (text = input) => {
    setError('');
    try {
      const cfg = settings.value.broker;
      const a = await answerInvite(cfg, text);
      cancel.current = a.cancel;
      setReply(a.code);
      a.link.then((l) => { joined.current = true; joinLink(cfg, l); go('room', true); }, (e) => setError(messageOf(e)));
    } catch (e) { setError(messageOf(e)); }
  };
  return (
    <section class="card">
      <h3>{reply ? t().multi.replyTitle : t().multi.answerTitle}</h3>
      {reply ? (
        <>
          <p>{t().multi.replyBody}</p>
          <Qr text={reply} />
          <CopyButton text={reply} label={t().multi.copyReply} />
        </>
      ) : (
        <>
          <p>{t().multi.answerBody}</p>
          <textarea aria-label={t().multi.inviteCode} rows={3} value={input} onInput={(e) => setInput(e.currentTarget.value)} />
          <div class="row">
            <button type="button" class="btn primary" disabled={!input.trim()} onClick={() => void withoutRoom(() => void answer())}>{t().multi.createReply}</button>
            <ScanButton onScan={(t) => { setInput(t); void withoutRoom(() => void answer(t)); }} />
          </div>
        </>
      )}
      {error && <p class="error" role="alert">{errorText(error)}</p>}
    </section>
  );
}
