import { useEffect, useRef, useState } from 'preact/hooks';
import type { MatchHost } from '../match/host';
import { MODES, type MatchConfig, type MatchState, type Player } from '../match/protocol';
import { findInviteBase, inviteBase, inviteLink, offerLink } from '../net/brokers';
import { createInvite, type Invite } from '../net/manual';
import type { BrokerConfig } from '../game/settings';
import { CopyButton, Segmented, Toggle } from './common';
import { askToLeaveRoom } from './leaving';
import { Match } from './Match';
import { describe, normalise, PuzzlePicker } from './Picker';
import { Qr, ScanButton } from './Qr';
import { SymbolStyle } from './Symbols';
import { go } from './router';
import { lastRoom, leaveRoom, resumeRoom, room, saveConfig, type Room } from './session';

export const slotColor = (slot: number) => ({ '--own': `var(--p${slot})` });

/** Keeps the screen on: a sleeping host would take the match down with it. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let live = true;
    const get = async () => {
      if (document.hidden) return;
      try { lock = await navigator.wakeLock?.request('screen'); if (!live) void lock?.release(); } catch { /* not allowed, e.g. low battery */ }
    };
    void get();
    document.addEventListener('visibilitychange', get);
    return () => { live = false; void lock?.release(); document.removeEventListener('visibilitychange', get); };
  }, []);
}

export function RoomPage() {
  const r = room.value;
  useEffect(() => {
    if (r) return;
    let live = true;
    void lastRoom().then((last) => { if (live && !room.value && !(last && resumeRoom(last))) go('multi', true); });
    return () => { live = false; };
  }, [r]);
  return r ? <InRoom key={r.client} r={r} /> : <main class="page narrow"><p class="muted">Returning to your room…</p></main>;
}

function InRoom({ r }: { r: Room }) {
  useWakeLock();
  useEffect(() => { if (r.host) void findInviteBase(); }, []);
  const { client, host } = r;
  const st = client.state.value;
  const status = client.status.value;
  // Nothing to lose here: the room could not be entered or is gone.
  const out = () => { leaveRoom(); go('multi'); };
  const askOut = () => askToLeaveRoom({ hosting: !!host, code: r.code, then: () => go('multi') });
  if (status === 'closed') return (
    <main class="page narrow"><h2>The host closed this room</h2>
      <button type="button" class="btn primary" onClick={out}>Back</button></main>
  );
  if (status === 'refused' || (status === 'lost' && !st)) return (
    <main class="page narrow">
      <h2>Could not join</h2>
      <p class="error" role="alert">{client.error.value}</p>
      <div class="row">
        {status === 'lost' && r.code && <button type="button" class="btn primary" onClick={() => client.retry()}>Try again</button>}
        <button type="button" class="btn" onClick={out}>Back</button>
      </div>
    </main>
  );
  if (!st && status === 'retrying') return (
    <main class="page narrow"><h2>Returning to room <span class="code">{r.code}</span>…</h2>
      <p class="muted" role="status">The host may be away for a moment. You will be connected as soon as they are back.</p>
      <button type="button" class="btn" onClick={askOut}>Leave room</button></main>
  );
  if (!st) return (
    <main class="page narrow"><h2>Joining {r.code ? <>room <span class="code">{r.code}</span></> : 'the match'}…</h2>
      <p class="muted">This can take up to half a minute.</p>
      <button type="button" class="btn" onClick={out}>Cancel</button></main>
  );
  if (st.puzzle && client.layout.value) return <SymbolStyle christmas={st.config.christmas}><Match r={r} st={st} /></SymbolStyle>;
  return (
    <main class="page lobby">
      <section>
        <h2>{r.code ? <>Room <span class="code">{r.code}</span></> : 'Your room'}</h2>
        {status !== 'open' && <p class="notice">{status === 'lost' ? client.error.value : 'Reconnecting…'}</p>}
        {r.error && <p class="error" role="alert">{r.error}</p>}
        <Players players={st.players} you={client.slot.value} />
        {host && <Invitation r={r} />}
      </section>
      <section>{host ? <Setup host={host} st={st} /> : <Waiting st={st} />}</section>
      {host && <StartBar host={host} busy={st.phase === 'generating'} />}
      <button type="button" class="btn quiet exit" onClick={askOut}>{host ? 'Close room' : 'Leave room'}</button>
    </main>
  );
}

const Players = ({ players, you }: { players: Player[]; you: number }) => (
  <ul class="players">
    {players.map((p) => <li key={p.slot} style={slotColor(p.slot)}><i class="swatch" />{p.name}{p.slot === you && <small>you</small>}</li>)}
  </ul>
);

export const Invitation = ({ r }: { r: Room }) => (
  <>
    {r.broker.kind !== 'local' && !inviteBase.value && (
      <p class="notice">Invite links from here only open on this device. To invite others, start the server with “npm run lan”.</p>
    )}
    {r.code ? <CodeInvite r={r} /> : <ManualInvite host={r.host!} cfg={r.broker} />}
  </>
);

function CodeInvite({ r }: { r: Room }) {
  const link = inviteLink(r.broker, r.code);
  return (
    <div class="invite">
      {r.broker.kind !== 'local' && <Qr text={link} />}
      <div>
        <p>{r.broker.kind === 'local' ? 'Open this link in another window of this browser.' : 'Others can scan this, open the link or type the code.'}</p>
        <CopyButton text={link} label="Copy invite link" />
      </div>
    </div>
  );
}

function ManualInvite({ host, cfg }: { host: MatchHost; cfg: BrokerConfig }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const open = useRef<Invite | null>(null);
  useEffect(() => () => open.current?.cancel(), []);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const create = () => run(async () => { open.current?.cancel(); open.current = await createInvite(cfg); setInvite(open.current); });
  const accept = (text: string) => run(async () => {
    host.addLink(await invite!.accept(text));
    open.current = null;
    setInvite(null);
    setReply('');
  });
  if (!invite) return (
    <div class="invite-manual"><p>Each player needs their own invite.</p>
      <button type="button" class="btn primary" disabled={busy} onClick={create}>{busy ? 'Preparing invite…' : 'Invite a player'}</button>
      {error && <p class="error" role="alert">{error}</p>}</div>
  );
  return (
    <div class="invite-manual">
      <p>1. Let the other player scan this, or send them the link.</p>
      <Qr text={offerLink(invite.code)} />
      <CopyButton text={offerLink(invite.code)} label="Copy invite link" />
      <p>2. Enter the reply code they get.</p>
      <textarea aria-label="Reply code" rows={3} value={reply} onInput={(e) => setReply(e.currentTarget.value)} />
      <div class="row">
        <button type="button" class="btn primary" disabled={busy || !reply.trim()} onClick={() => accept(reply)}>{busy ? 'Connecting…' : 'Connect'}</button>
        <ScanButton onScan={(t) => { setReply(t); void accept(t); }} />
        <button type="button" class="btn quiet" onClick={() => { invite.cancel(); open.current = null; setInvite(null); setError(''); }}>Cancel</button>
      </div>
      {error && <p class="error" role="alert">{error}</p>}
    </div>
  );
}

function Setup({ host, st }: { host: MatchHost; st: MatchState }) {
  const c = st.config;
  const set = (patch: Partial<MatchConfig>) => { const next = { ...c, ...patch }; saveConfig(next); host.configure(next); };
  return (
    <>
      <fieldset class="modes">
        <legend>Mode</legend>
        {MODES.map((m) => (
          <label key={m.id} class={m.id === c.mode ? 'on' : ''}>
            <input type="radio" name="mode" checked={m.id === c.mode} onChange={() => set({ mode: m.id })} />
            <strong>{m.name}</strong><span>{m.about}</span>
          </label>
        ))}
      </fieldset>
      {c.mode === 'claim' && (
        <div class="row wide">
          <Segmented label="Wrong digit costs" value={c.penalty} options={[0, 1, 2].map((v) => ({ value: v, label: v === 1 ? '1 point' : v ? `${v} points` : 'Nothing' }))} onChange={(penalty) => set({ penalty })} />
          <Segmented label="and locks you out for" value={c.lockout} options={[0, 3, 5, 10].map((v) => ({ value: v, label: `${v} s` }))} onChange={(lockout) => set({ lockout })} />
        </div>
      )}
      {c.mode === 'coop' && <Toggle label="Mark mistakes right away" checked={c.showMistakes} onChange={(showMistakes) => set({ showMistakes })} />}
      <PuzzlePicker value={c} onChange={(p) => set(normalise(p))} />
      {st.players.length < 2 && <p class="muted">Nobody else is here yet. You can start now, and others can join later.</p>}
    </>
  );
}

/** Stays in view while the host scrolls through the options. */
function StartBar({ host, busy }: { host: MatchHost; busy: boolean }) {
  const [error, setError] = useState('');
  const start = () => { setError(''); host.start().catch((e) => setError(`Could not create a puzzle: ${e instanceof Error ? e.message : e}`)); };
  return (
    <div class="start-bar">
      {error && <p class="error" role="alert">{error}</p>}
      <button type="button" class="btn primary big" disabled={busy} onClick={start}>{busy ? 'Creating puzzle…' : 'Start match'}</button>
    </div>
  );
}

function rulesOf({ mode, penalty, lockout, showMistakes }: MatchConfig): string {
  if (mode === 'coop') return showMistakes ? 'Mistakes are marked right away.' : 'Mistakes are not marked.';
  if (mode === 'race') return 'A full board with a mistake does not count. You are told that something is wrong, but not where.';
  const cost = [penalty > 0 && `costs ${penalty} ${penalty === 1 ? 'point' : 'points'}`, lockout > 0 && `locks you out for ${lockout} seconds`].filter(Boolean);
  return `A wrong digit ${cost.length ? cost.join(' and ') : 'has no penalty'}.`;
}

function Waiting({ st }: { st: MatchState }) {
  const m = MODES.find((x) => x.id === st.config.mode)!;
  return (
    <div class="card">
      <h3>{m.name}</h3><p>{m.about}</p><p>{rulesOf(st.config)}</p><p>Puzzle: {describe(st.config)}</p>
      <p class="muted">{st.phase === 'generating' ? 'Creating the puzzle…' : 'Waiting for the host to start.'}</p>
    </div>
  );
}
