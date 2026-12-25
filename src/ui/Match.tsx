import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { conflicts, outdatedNotes } from '../game/board';
import { errorText, list, percent, t } from '../i18n';
import type { MatchState } from '../match/protocol';
import { connected } from '../net/online';
import { Board } from './Board';
import { Code, formatTime, Icon, Overlay, useTick } from './common';
import { useBoardInput } from './input';
import { Pad } from './Pad';
import { describe } from './Picker';
import { HostOffline, Reconnecting } from './Connection';
import { leaveLobby, leaveMatch } from './leaving';
import { Invitation, playerName, slotColor } from './Room';
import { setGuard } from './router';
import type { Room } from './session';

const NONE = new Set<number>();

export function Match({ r, st }: { r: Room; st: MatchState }) {
  const { client, host } = r;
  const L = client.layout.value!;
  const board = client.board.value;
  const me = client.slot.value;
  const { mode } = st.config;
  const solution = st.puzzle?.solution;
  const live = st.phase === 'playing' && client.status.value === 'open';
  const lockLeft = client.lockedUntil.value - Date.now();
  const locked = live && lockLeft > 0;
  useTick(locked || st.phase === 'countdown' ? 100 : 1000, st.phase !== 'done' && st.phase !== 'paused');
  const clock = st.phase === 'playing' ? Date.now() - client.startedAt.value : st.clock;

  const input = useBoardInput(L, board, {
    value: (c, v) => client.setValue(c, v),
    note: (c, v) => client.toggleNote(c, v),
    undo: () => client.undo(),
    redo: () => client.redo(),
  }, live);
  useEffect(() => client.setCursor(input.selected), [input.selected]);
  const old = useMemo(() => st.config.outdated === 'strike' ? outdatedNotes(L, board.values, board.notes) : undefined, [L, board.values, board.notes, st.config.outdated]);

  const bad = useMemo(() => {
    const s = conflicts(L, board.values);
    if (mode === 'coop' && st.config.showMistakes && solution) board.values.forEach((v, i) => v && v !== solution[i] && s.add(i));
    return s;
  }, [L, board.values, solution]);
  const watchers = useMemo(() => {
    const online = new Set(st.players.filter((p) => p.online).map((p) => p.slot));
    return new Map(Object.entries(client.cursors.value).filter(([s]) => Number(s) !== me && online.has(Number(s))).map(([s, c]) => [c, Number(s)]));
  }, [client.cursors.value, st.players, me]);

  const [inviting, setInviting] = useState(false);
  const flash = client.flash.value;
  const text = t().match;
  /** Null for the reader, since “you” needs different grammar. */
  const who = (slot: number) => {
    if (slot === me) return null;
    const p = st.players.find((x) => x.slot === slot);
    return p ? playerName(p) : text.someone;
  };
  // Nobody gets to study the board while the clock stands still.
  const hidden = st.phase === 'countdown' || st.phase === 'paused';
  const blank = () => board.values.map(() => 0);
  const stuck = live && mode === 'coop' && board.values.every(Boolean);
  const status = client.status.value;

  const running = st.phase === 'countdown' || st.phase === 'playing' || st.phase === 'paused';
  useEffect(() => {
    if (!running) return;
    setGuard((to) => { if (to === 'room' || client.status.value === 'lost') return true; leaveMatch(r, to); return false; });
    return () => { setGuard(null); };
  }, [r, running]);
  const back = () => {
    if (running) leaveMatch(r);
    else if (host) host.stop(); // from the result to the room setup
    else leaveLobby(r);
  };

  return (
    <main class="play versus" style={{ '--mark': 'var(--ink)', '--pen': `var(--p${me})` }}>
      <div class="bar">
        <button type="button" class="btn icon-only quiet" aria-label={t().common.back} onClick={back}><Icon name="back" /></button>
        <span class="what">{t().modes[mode].name}: {describe(st.config)}</span>
        <span class="time">{formatTime(clock)}</span>
        {(st.phase === 'playing' || st.phase === 'paused') && (
          <button type="button" class="btn icon-only quiet" aria-label={st.phase === 'paused' ? text.resumeAll : text.pauseAll} disabled={status !== 'open'}
            onClick={() => (st.phase === 'paused' ? client.resume() : client.pause())}><Icon name={st.phase === 'paused' ? 'play' : 'pause'} /></button>
        )}
        {host && <button type="button" class="btn icon-only quiet" aria-label={text.invite} onClick={() => setInviting(true)}><Icon name="invite" /></button>}
        {inviting && <InviteDialog r={r} players={st.players.filter((p) => p.online).length} onClose={() => setInviting(false)} />}
      </div>
      <Scores st={st} me={me} owners={client.owners.value} open={st.puzzle!.givens.filter((g) => !g).length} total={L.size} />
      <div class="stage">
        <Board L={L} givens={hidden ? blank() : board.givens} values={hidden ? blank() : board.values} notes={hidden ? blank() : board.notes}
          selected={input.selected} digit={hidden ? 0 : input.digit} bad={hidden ? NONE : bad} onTap={input.tap} outdated={hidden ? undefined : old} owners={hidden ? undefined : client.owners.value} watchers={hidden ? undefined : watchers} pending={client.pending.value} flash={flash} />
        {st.phase === 'countdown' && (
          <Overlay>
            {st.pausedBy > 0 && <p>{text.resumedBy(who(st.pausedBy))}</p>}
            <strong class="count">{Math.max(1, Math.ceil((client.goAt.value - Date.now()) / 1000))}</strong>
          </Overlay>
        )}
        {st.phase === 'paused' && (
          <Overlay>
            <h2>{t().common.paused}</h2>
            <p>{text.pausedBy(who(st.pausedBy))}</p>
            <button type="button" class="btn primary big" disabled={status !== 'open'} onClick={() => client.resume()}>{text.resumeAll}</button>
          </Overlay>
        )}
      </div>
      <aside class="side">
        <div class="message" aria-live="polite">
          {status !== 'open' ? (
            <p class="error">{status === 'lost' ? <>{errorText(client.error.value)} {r.code
              ? <button type="button" class="link" onClick={() => client.retry()}>{t().common.tryAgain}</button>
              : <>{text.needInvite} <a href="#/join?via=manual">{text.answerInvite}</a></>}</>
              : <Reconnecting client={client} />}</p>
          ) : host && r.broker.kind !== 'local' && !connected.value ? (
            <p class="error"><HostOffline /></p>
          ) : r.error ? <p class="error">{r.error()}</p>
            : client.rejected.value || stuck ? <p>{t().common.somethingWrong}</p>
            : locked ? <p class="error">{text.locked(Math.ceil(lockLeft / 1000))}</p>
            : flash && live ? <p>{(flash.kind === 'claim' ? text.took : text.missed)(who(flash.by))}</p> : null}
        </div>
        {st.phase === 'done' ? <Result r={r} st={st} who={who} /> : (
            <Pad L={L} input={input} disabled={!live || (locked && !input.noteMode)} canUndo={client.canUndo.value} canRedo={client.canRedo.value}
              onUndo={() => client.undo()} onRedo={() => client.redo()} onFill={st.config.fillNotes ? () => client.fillNotes() : undefined} onClear={st.config.fillNotes ? () => client.clearNotes() : undefined} hasNotes={board.notes.some(Boolean)} />
        )}
      </aside>
    </main>
  );
}

function InviteDialog({ r, players, onClose }: { r: Room; players: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const before = useRef(players);
  useEffect(() => ref.current?.showModal(), []);
  // Done once somebody arrives.
  useEffect(() => { if (players > before.current) onClose(); before.current = players; }, [players]);
  return (
    <dialog ref={ref} class="invite-dialog" onClose={onClose} aria-labelledby="invite-title">
      <h2 id="invite-title">{r.code ? t().room.title(<Code>{r.code}</Code>) : t().room.invitePlayer}</h2>
      <p>{t().match.seatKept}</p>
      <Invitation r={r} />
      <div class="row end"><button type="button" class="btn" onClick={() => ref.current?.close()}>{t().common.close}</button></div>
    </dialog>
  );
}

function Scores({ st, me, owners, open, total }: { st: MatchState; me: number; owners: number[]; open: number; total: number }) {
  const { mode } = st.config;
  const held = (slot: number) => owners.filter((o) => o === slot).length;
  const pct = (filled: number) => Math.max(0, filled - (total - open)) / open;
  return (
    <div class="scores">
      <ul>
        {st.players.map((p) => (
          <li key={p.slot} class={p.online ? '' : 'off'} style={slotColor(p.slot)}>
            <i class="swatch" /><span>{p.slot === me ? t().match.you : playerName(p)}{!p.online && ` ${p.left ? t().match.left : t().match.offline}`}</span>
            <strong>{mode === 'claim' ? p.score : mode === 'race' ? percent(pct(p.filled)) : held(p.slot)}</strong>
          </li>
        ))}
      </ul>
      {mode === 'race'
        ? <div class="lanes" aria-hidden="true">{st.players.map((p) => <i key={p.slot} style={{ ...slotColor(p.slot), width: 100 * pct(p.filled) + '%' }} />)}</div>
        : <div class="front" aria-hidden="true">{st.players.map((p) => <i key={p.slot} style={{ ...slotColor(p.slot), flexGrow: held(p.slot) }} />)}<i class="rest" style={{ flexGrow: owners.length ? open - owners.filter(Boolean).length : 1 }} /></div>}
    </div>
  );
}

function Result({ r, st, who }: { r: Room; st: MatchState; who: (slot: number) => string | null }) {
  const text = t().match;
  const nameOf = (slot: number) => who(slot) ?? text.you;
  const { winners, solved } = st.result ?? { winners: [], solved: false };
  const { mode } = st.config;
  const title = mode === 'coop' ? (solved ? text.solvedTogether(formatTime(st.clock)) : text.ended)
    : !winners.length ? text.noWinner
    : winners.length > 1 ? text.draw(list(winners.map(nameOf)))
    : text.wins(who(winners[0]));
  const ranked = [...st.players].sort((a, b) => b.score - a.score);
  return (
    <div class="done">
      <h2>{title}</h2>
      {mode === 'claim' && (
        <table><thead><tr><th>{text.player}</th><th>{text.points}</th><th>{text.misses}</th></tr></thead>
          <tbody>{ranked.map((p) => <tr key={p.slot} style={slotColor(p.slot)}><td><i class="swatch" />{nameOf(p.slot)}</td><td>{p.score}</td><td>{p.misses}</td></tr>)}</tbody></table>
      )}
      {mode === 'race' && solved && <p>{text.solvedIn(formatTime(st.clock))}</p>}
      {r.host ? (
        <>
          <button type="button" class="btn primary big" onClick={() => void r.host!.start().catch(() => {})}>{text.again}</button>
          <button type="button" class="btn" onClick={() => r.host!.stop()}>{text.change}</button>
        </>
      ) : <p class="muted">{text.hostCanStart}</p>}
    </div>
  );
}
