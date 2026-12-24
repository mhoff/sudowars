import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { conflicts } from '../game/board';
import { settings } from '../game/settings';
import { MODES, type MatchState } from '../match/protocol';
import { Board } from './Board';
import { formatTime, Icon, Overlay, useTick } from './common';
import { useBoardInput } from './input';
import { Pad } from './Pad';
import { describe } from './Picker';
import { askToLeaveRoom, leaveMatch } from './leaving';
import { Invitation, slotColor } from './Room';
import { go, setGuard } from './router';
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
    value: (c, v) => client.setValue(c, v, settings.value.tidyNotes),
    note: (c, v) => client.toggleNote(c, v),
    undo: () => client.undo(),
    redo: () => client.redo(),
  }, live);
  const tap = (cell: number) => { input.tap(cell); client.setCursor(cell); };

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
  const nameOf = (slot: number) => (slot === me ? 'You' : st.players.find((p) => p.slot === slot)?.name ?? 'Someone');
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
    else askToLeaveRoom({ hosting: false, code: r.code, then: () => go('multi') });
  };

  return (
    <main class="play versus" style={{ '--mark': 'var(--ink)', '--pen': `var(--p${me})` }}>
      <div class="bar">
        <button type="button" class="btn icon-only quiet" aria-label="Back" onClick={back}><Icon name="back" /></button>
        <span class="what">{MODES.find((m) => m.id === mode)!.name}: {describe(st.config)}</span>
        <span class="time">{formatTime(clock)}</span>
        {(st.phase === 'playing' || st.phase === 'paused') && (
          <button type="button" class="btn icon-only quiet" aria-label={st.phase === 'paused' ? 'Resume' : 'Pause for everyone'} disabled={status !== 'open'}
            onClick={() => (st.phase === 'paused' ? client.resume() : client.pause())}><Icon name={st.phase === 'paused' ? 'play' : 'pause'} /></button>
        )}
        {host && <button type="button" class="btn icon-only quiet" aria-label="Invite players" onClick={() => setInviting(true)}><Icon name="invite" /></button>}
        {inviting && <InviteDialog r={r} players={st.players.filter((p) => p.online).length} onClose={() => setInviting(false)} />}
      </div>
      <Scores st={st} me={me} owners={client.owners.value} open={st.puzzle!.givens.filter((g) => !g).length} total={L.size} />
      <div class="stage">
        <Board L={L} givens={hidden ? blank() : board.givens} values={hidden ? blank() : board.values} notes={hidden ? blank() : board.notes}
          selected={input.selected} digit={hidden ? 0 : input.digit} bad={hidden ? NONE : bad} onTap={tap} owners={hidden ? undefined : client.owners.value} watchers={hidden ? undefined : watchers} pending={client.pending.value} flash={flash} />
        {st.phase === 'countdown' && (
          <Overlay>
            {st.pausedBy > 0 && <p>{nameOf(st.pausedBy)} resumed the match</p>}
            <strong class="count">{Math.max(1, Math.ceil((client.goAt.value - Date.now()) / 1000))}</strong>
          </Overlay>
        )}
        {st.phase === 'paused' && (
          <Overlay>
            <h2>Paused</h2>
            <p>{nameOf(st.pausedBy)} paused the match.</p>
            <button type="button" class="btn primary big" disabled={status !== 'open'} onClick={() => client.resume()}>Resume for everyone</button>
          </Overlay>
        )}
      </div>
      <aside class="side">
        <div class="message" aria-live="polite">
          {status !== 'open' ? (
            <p class="error">{status === 'lost' ? <>{client.error.value} {r.code
              ? <button type="button" class="link" onClick={() => client.retry()}>Try again</button>
              : <>Ask for a new invite to get your seat back. <a href="#/join?via=manual">Answer an invite</a></>}</>
              : 'Connection lost. Reconnecting…'}</p>
          ) : r.error ? <p class="error">{r.error}</p>
            : client.notice.value || stuck ? <p>{client.notice.value || 'The board is full, but something is wrong. Keep looking.'}</p>
            : locked ? <p class="error">Wrong digit. Locked for {Math.ceil(lockLeft / 1000)} s.</p>
            : flash && live ? <p>{nameOf(flash.by)} {flash.kind === 'claim' ? 'took a cell.' : 'missed.'}</p> : null}
        </div>
        {st.phase === 'done' ? <Result r={r} st={st} me={me} nameOf={nameOf} /> : (
            <Pad L={L} input={input} disabled={!live || (locked && !input.noteMode)} canUndo={client.canUndo.value} canRedo={client.canRedo.value}
              onUndo={() => client.undo()} onRedo={() => client.redo()} onFill={() => client.fillNotes()} onClear={() => client.clearNotes()} hasNotes={board.notes.some(Boolean)} />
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
      <h2 id="invite-title">{r.code ? <>Room <span class="code">{r.code}</span></> : 'Invite a player'}</h2>
      <p>Players who lost their connection get their seat back.</p>
      <Invitation r={r} />
      <div class="row end"><button type="button" class="btn" onClick={() => ref.current?.close()}>Close</button></div>
    </dialog>
  );
}

function Scores({ st, me, owners, open, total }: { st: MatchState; me: number; owners: number[]; open: number; total: number }) {
  const { mode } = st.config;
  const held = (slot: number) => owners.filter((o) => o === slot).length;
  const pct = (filled: number) => Math.round((100 * Math.max(0, filled - (total - open))) / open);
  return (
    <div class="scores">
      <ul>
        {st.players.map((p) => (
          <li key={p.slot} class={p.online ? '' : 'off'} style={slotColor(p.slot)}>
            <i class="swatch" /><span>{p.slot === me ? 'You' : p.name}{!p.online && ' (offline)'}</span>
            <strong>{mode === 'claim' ? p.score : mode === 'race' ? pct(p.filled) + '%' : held(p.slot)}</strong>
          </li>
        ))}
      </ul>
      {mode === 'race'
        ? <div class="lanes" aria-hidden="true">{st.players.map((p) => <i key={p.slot} style={{ ...slotColor(p.slot), width: pct(p.filled) + '%' }} />)}</div>
        : <div class="front" aria-hidden="true">{st.players.map((p) => <i key={p.slot} style={{ ...slotColor(p.slot), flexGrow: held(p.slot) }} />)}<i class="rest" style={{ flexGrow: owners.length ? open - owners.filter(Boolean).length : 1 }} /></div>}
    </div>
  );
}

function Result({ r, st, me, nameOf }: { r: Room; st: MatchState; me: number; nameOf: (s: number) => string }) {
  const { winners, solved } = st.result ?? { winners: [], solved: false };
  const { mode } = st.config;
  const title = mode === 'coop' ? (solved ? `Solved together in ${formatTime(st.clock)}` : 'Match ended')
    : !winners.length ? 'Match ended without a winner'
    : winners.length > 1 ? `Draw between ${winners.map(nameOf).join(' and ')}`
    : winners[0] === me ? 'You win' : `${nameOf(winners[0])} wins`;
  const ranked = [...st.players].sort((a, b) => b.score - a.score);
  return (
    <div class="done">
      <h2>{title}</h2>
      {mode === 'claim' && (
        <table><thead><tr><th>Player</th><th>Points</th><th>Misses</th></tr></thead>
          <tbody>{ranked.map((p) => <tr key={p.slot} style={slotColor(p.slot)}><td><i class="swatch" />{nameOf(p.slot)}</td><td>{p.score}</td><td>{p.misses}</td></tr>)}</tbody></table>
      )}
      {mode === 'race' && solved && <p>Solved in {formatTime(st.clock)}.</p>}
      {r.host ? (
        <>
          <button type="button" class="btn primary big" onClick={() => void r.host!.start().catch(() => {})}>Play again</button>
          <button type="button" class="btn" onClick={() => r.host!.stop()}>Change puzzle or mode</button>
        </>
      ) : <p class="muted">The host can start another match.</p>}
    </div>
  );
}
