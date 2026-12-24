import { useEffect, useRef, useState } from 'preact/hooks';
import { settings, updateBroker, updateSettings, type BrokerConfig } from '../game/settings';
import { brokerFromInvite, BROKERS } from '../net/brokers';
import { answerInvite } from '../net/manual';
import { CopyButton } from './common';
import { Qr, ScanButton } from './Qr';
import { go, route } from './router';
import { enterRoom, returnIfMine, withoutRoom } from './leaving';
import { hostRoom, joinLink } from './session';
import { ReturnToRoom } from './ReturnToRoom';

const NameField = () => (
  <label class="field">Your name
    <input type="text" maxLength={20} autocomplete="nickname" value={settings.value.name} placeholder="Shown to other players" onInput={(e) => updateSettings({ name: e.currentTarget.value })} />
  </label>
);

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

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
    catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  };
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (
    <main class="page narrow">
      <ReturnToRoom />
      <section>
        <h2>Play with others</h2>
        <NameField />
        <label class="field">Connect through
          <select value={cfg.kind} onChange={(e) => updateBroker({ kind: e.currentTarget.value as BrokerConfig['kind'] })}>
            {BROKERS.map((b) => <option key={b.kind} value={b.kind}>{b.name}</option>)}
          </select>
          <small>{BROKERS.find((b) => b.kind === cfg.kind)!.about} <a href="#/settings">Server settings</a></small>
        </label>
      </section>
      <section class="card">
        <h3>Open a room</h3>
        <p>You pick the puzzle and the mode. Up to 8 players.</p>
        <button type="button" class="btn primary big" disabled={busy} onClick={() => void withoutRoom(open)}>{busy ? 'Opening room…' : 'Open a room'}</button>
        {error && <p class="error" role="alert">{error}</p>}
      </section>
      {manual ? <AnswerInvite offer="" /> : (
        <form class="card" onSubmit={(e) => { e.preventDefault(); void enterRoom(cfg, clean); }}>
          <h3>Join a room</h3>
          <p>Use the same connection type as the host, or just open their invite link.</p>
          <div class="row">
            <input type="text" class="code-input" aria-label="Room code" placeholder="Room code" value={code} maxLength={8} autocapitalize="characters" autocomplete="off" spellcheck={false} onInput={(e) => setCode(e.currentTarget.value)} />
            <button type="submit" class="btn primary" disabled={clean.length !== 6}>Join</button>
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
  if (q.get('via') === 'manual') return <main class="page narrow"><section><h2>You are invited</h2><NameField /></section><AnswerInvite offer={q.get('offer') ?? ''} /></main>;
  const cfg = brokerFromInvite(q, settings.value.broker);
  const code = (q.get('room') ?? '').toUpperCase();
  const custom = cfg.kind === 'peerjs' ? [cfg.peerServer].filter(Boolean) : cfg.kind in cfg.relays ? cfg.relays[cfg.kind as 'nostr'] : [];
  if (!/^[A-Z0-9]{6}$/.test(code)) return <main class="page narrow"><h2>This invite is incomplete</h2><p>Ask the host to send the link again.</p><a class="btn" href="#/multi">Enter a code instead</a></main>;
  return (
    <main class="page narrow">
      <section>
        <h2>Join room <span class="code">{code}</span></h2>
        <NameField />
        <p class="muted">Connects through {BROKERS.find((b) => b.kind === cfg.kind)!.name}{custom.length ? `: ${custom.join(', ')}` : ''}.</p>
        <button type="button" class="btn primary big" onClick={() => { void enterRoom(cfg, code, true); }}>Join</button>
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
      a.link.then((l) => { joined.current = true; joinLink(cfg, l); go('room', true); }, (e) => setError(message(e)));
    } catch (e) { setError(message(e)); }
  };
  return (
    <section class="card">
      <h3>{reply ? 'Send this reply to the host' : 'Answer an invite'}</h3>
      {reply ? (
        <>
          <p>The match opens here as soon as the host enters it. Keep this page open.</p>
          <Qr text={reply} />
          <CopyButton text={reply} label="Copy reply code" />
        </>
      ) : (
        <>
          <p>Paste or scan the host's invite code. You get a reply code to send back.</p>
          <textarea aria-label="Invite code" rows={3} value={input} onInput={(e) => setInput(e.currentTarget.value)} />
          <div class="row">
            <button type="button" class="btn primary" disabled={!input.trim()} onClick={() => void withoutRoom(() => void answer())}>Create reply</button>
            <ScanButton onScan={(t) => { setInput(t); void withoutRoom(() => void answer(t)); }} />
          </div>
        </>
      )}
      {error && <p class="error" role="alert">{error}</p>}
    </section>
  );
}
