import { useEffect, useRef, useState } from 'preact/hooks';
import type { MatchHost } from '../match/host';
import { MODES, type MatchConfig, type MatchState, type Player } from '../match/protocol';
import { findInviteBase, inviteBase, inviteLink, offerLink } from '../net/brokers';
import { connected } from '../net/online';
import { createInvite, type Invite } from '../net/manual';
import { symbolsOf } from '../engine/variants';
import type { BrokerConfig } from '../game/settings';
import { messageOf } from '../errors';
import { errorText, t } from '../i18n';
import { BackTitle, Code, CopyButton, Segmented, Toggle } from './common';
import { HostOffline, Reconnecting } from './Connection';
import { leaveLobby } from './leaving';
import { Match } from './Match';
import { describe, normalise, PuzzlePicker } from './Picker';
import { Qr, ScanButton } from './Qr';
import { SymbolStyle } from './Symbols';
import { go } from './router';
import { bringBack, lastRoom, leaveRoom, movedRoom, resumeRoom, room, saveConfig, type Room } from './session';

export const playerName = (p: Player) => p.name || t().room.player(p.slot);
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
  const moved = movedRoom.value;
  useEffect(() => {
    if (r || moved) return;
    let live = true;
    void lastRoom().then((last) => { if (live && !room.value && !(last && resumeRoom(last))) go('multi', true); });
    return () => { live = false; };
  }, [r, moved]);
  if (!r && moved) return (
    <main class="page narrow">
      <BackTitle label={t().common.back} onBack={() => go('multi')}>{t().room.moved}</BackTitle>
      <p>{t().room.movedBody}</p>
      <button type="button" class="btn primary" onClick={bringBack}>{t().room.continueHere}</button>
    </main>
  );
  return r ? <InRoom key={r.client} r={r} /> : <main class="page narrow"><p class="muted">{t().room.returning}</p></main>;
}

function InRoom({ r }: { r: Room }) {
  useWakeLock();
  useEffect(() => { if (r.host) void findInviteBase(); }, []);
  const { client, host } = r;
  const st = client.state.value;
  const status = client.status.value;
  const text = t().room;
  const code = r.code && <Code>{r.code}</Code>;
  // Nothing to lose here: the room could not be entered or is gone.
  const out = () => { leaveRoom(); go('multi'); };
  const back = () => leaveLobby(r);
  if (status === 'closed') return (
    <main class="page narrow"><h2>{text.closedByHost}</h2>
      <button type="button" class="btn primary" onClick={out}>{t().common.back}</button></main>
  );
  if (status === 'refused' || (status === 'lost' && !st)) return (
    <main class="page narrow">
      <h2>{text.couldNotJoin}</h2>
      <p class="error" role="alert">{errorText(client.error.value)}</p>
      <div class="row">
        {status === 'lost' && r.code && <button type="button" class="btn primary" onClick={() => client.retry()}>{t().common.tryAgain}</button>}
        <button type="button" class="btn" onClick={out}>{t().common.back}</button>
      </div>
    </main>
  );
  if (!st && status === 'retrying') return (
    <main class="page narrow"><BackTitle label={t().common.back} onBack={back}>{text.returningTo(code)}</BackTitle>
      <p class="muted" role="status">{client.trouble.value ? <Reconnecting client={client} /> : text.returningBody}</p>
      {client.trouble.value === 'broker' && <p class="muted">{t().connection.otherType}</p>}</main>
  );
  if (!st) return (
    <main class="page narrow"><h2>{text.joining(code)}</h2>
      <p class="muted">{text.joiningBody}</p>
      <button type="button" class="btn" onClick={out}>{t().common.cancel}</button></main>
  );
  if (st.puzzle && client.layout.value) return <SymbolStyle set={symbolsOf(st.config)}><Match r={r} st={st} /></SymbolStyle>;
  return (
    <main class="page lobby">
      <section>
        <BackTitle label={t().common.back} onBack={back}>{text.title(code)}</BackTitle>
        {status !== 'open' && <p class="notice">{status === 'lost' ? errorText(client.error.value) : <Reconnecting client={client} />}</p>}
        {host && r.broker.kind !== 'local' && !connected.value && <p class="notice" role="status"><HostOffline /></p>}
        {r.error && <p class="error" role="alert">{r.error()}</p>}
        <Players players={st.players} you={client.slot.value} />
        {host && <Invitation r={r} />}
      </section>
      <section>{host ? <Setup host={host} st={st} /> : <Waiting st={st} />}</section>
      {host && <StartBar host={host} busy={st.phase === 'generating'} />}
    </main>
  );
}

const Players = ({ players, you }: { players: Player[]; you: number }) => (
  <ul class="players">
    {players.map((p) => <li key={p.slot} style={slotColor(p.slot)}><i class="swatch" />{playerName(p)}{p.slot === you && <small>{t().room.you}</small>}</li>)}
  </ul>
);

export const Invitation = ({ r }: { r: Room }) => (
  <>
    {r.broker.kind !== 'local' && !inviteBase.value && (
      <p class="notice">{t().room.onlyThisDevice}</p>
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
        <p>{r.broker.kind === 'local' ? t().room.openHere : t().room.shareCode}</p>
        <CopyButton text={link} label={t().room.copyLink} />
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
    try { await fn(); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  };
  const create = () => run(async () => { open.current?.cancel(); open.current = await createInvite(cfg); setInvite(open.current); });
  const accept = (text: string) => run(async () => {
    host.addLink(await invite!.accept(text));
    open.current = null;
    setInvite(null);
    setReply('');
  });
  const text = t().room;
  if (!invite) return (
    <div class="invite-manual"><p>{text.ownInvite}</p>
      <button type="button" class="btn primary" disabled={busy} onClick={create}>{busy ? text.preparing : text.invitePlayer}</button>
      {error && <p class="error" role="alert">{errorText(error)}</p>}</div>
  );
  return (
    <div class="invite-manual">
      <p>{text.step1}</p>
      <Qr text={offerLink(invite.code)} />
      <CopyButton text={offerLink(invite.code)} label={t().room.copyLink} />
      <p>{text.step2}</p>
      <textarea aria-label={text.replyCode} rows={3} value={reply} onInput={(e) => setReply(e.currentTarget.value)} />
      <div class="row">
        <button type="button" class="btn primary" disabled={busy || !reply.trim()} onClick={() => accept(reply)}>{busy ? text.connecting : text.connect}</button>
        <ScanButton onScan={(t) => { setReply(t); void accept(t); }} />
        <button type="button" class="btn quiet" onClick={() => { invite.cancel(); open.current = null; setInvite(null); setError(''); }}>{t().common.cancel}</button>
      </div>
      {error && <p class="error" role="alert">{errorText(error)}</p>}
    </div>
  );
}

function Setup({ host, st }: { host: MatchHost; st: MatchState }) {
  const c = st.config;
  const text = t().room;
  const set = (patch: Partial<MatchConfig>) => { const next = { ...c, ...patch }; saveConfig(next); host.configure(next); };
  return (
    <>
      <fieldset class="modes">
        <legend>{text.mode}</legend>
        {MODES.map((m) => (
          <label key={m} class={m === c.mode ? 'on' : ''}>
            <input type="radio" name="mode" checked={m === c.mode} onChange={() => set({ mode: m })} />
            <strong>{t().modes[m].name}</strong><span>{t().modes[m].about}</span>
          </label>
        ))}
      </fieldset>
      {c.mode === 'claim' && (
        <div class="row wide">
          <Segmented label={text.penalty} value={c.penalty} options={[0, 1, 2].map((v) => ({ value: v, label: text.points(v) }))} onChange={(penalty) => set({ penalty })} />
          <Segmented label={text.lockout} value={c.lockout} options={[0, 3, 5, 10].map((v) => ({ value: v, label: `${v} s` }))} onChange={(lockout) => set({ lockout })} />
        </div>
      )}
      {c.mode === 'coop' && <Toggle label={t().settings.showMistakes} checked={c.showMistakes} onChange={(showMistakes) => set({ showMistakes })} />}
      <PuzzlePicker value={c} onChange={(p) => set(normalise(p))} />
      {st.players.length < 2 && <p class="muted">{text.nobodyYet}</p>}
    </>
  );
}

/** Stays in view while the host scrolls through the options. */
function StartBar({ host, busy }: { host: MatchHost; busy: boolean }) {
  const [error, setError] = useState('');
  const start = () => { setError(''); host.start().catch((e) => setError(messageOf(e))); };
  return (
    <div class="start-bar">
      {error && <p class="error" role="alert">{t().puzzle.failed(errorText(error))}</p>}
      <button type="button" class="btn primary big" disabled={busy} onClick={start}>{busy ? t().puzzle.creating : t().room.start}</button>
    </div>
  );
}

function rulesOf({ mode, penalty, lockout, showMistakes }: MatchConfig): string {
  if (mode === 'coop') return t().rules.coop(showMistakes);
  if (mode === 'race') return t().rules.race;
  return t().rules.claim(penalty, lockout);
}

function Waiting({ st }: { st: MatchState }) {
  const m = t().modes[st.config.mode];
  return (
    <div class="card">
      <h3>{m.name}</h3><p>{m.about}</p><p>{rulesOf(st.config)}</p><p>{t().room.puzzle(describe(st.config))}</p>
      <p class="muted">{st.phase === 'generating' ? t().puzzle.creating : t().room.waiting}</p>
    </div>
  );
}
