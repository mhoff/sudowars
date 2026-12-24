import type { BrokerConfig } from '../game/settings';
import { ask, type Action } from './common';
import { go } from './router';
import { dismissRoom, joinRoom, lastRoom, leaveRoom, resumeRoom, room, type Room, type RoomRecord } from './session';

/** Every way of leaving, closing or replacing a room goes through here, so none happens unasked. */

const named = (code: string) => (code ? `room ${code}` : 'your room');

/** Leaves the open room, or drops a remembered one. */
function giveUp(last: RoomRecord | null): void {
  if (room.value) leaveRoom();
  else if (last) dismissRoom(last);
}

export function askToLeaveRoom(opts: { hosting: boolean; code: string; last?: RoomRecord | null; then: () => void }): void {
  const { hosting, code, last = null, then } = opts;
  ask(
    hosting ? `Close ${named(code)}?` : `Leave ${code ? `room ${code}` : 'this room'}?`,
    hosting ? 'This ends the room for everyone in it.' : 'The others can go on without you.',
    [{ label: hosting ? 'Close room' : 'Leave room', primary: true, run: () => { giveUp(last); then(); } }],
  );
}

/** The one dialog for getting out of a running match, whether by back arrow, menu or browser. */
export function leaveMatch({ client, host }: Room, to = 'multi'): void {
  const st = client.state.value;
  if (!st) return;
  const paused = st.phase === 'paused';
  const alone = st.players.length < 2;
  const actions: Action[] = [];
  if (client.status.value === 'open') actions.push({
    label: paused ? 'Stay paused and go back' : 'Pause and go back',
    hint: alone ? 'You can return to it later.' : 'The match waits for everyone. You can return to it later.',
    primary: true,
    run: () => { if (!paused) client.pause(); go(to); },
  });
  if (host) actions.push({ label: 'End match', hint: 'Stops the match but keeps the room open.', run: () => host.stop() });
  actions.push({
    label: host ? 'Close room' : 'Leave room',
    hint: host ? (alone ? 'Ends the match and the room.' : 'Ends the match and the room for everyone.') : 'The others play on without you.',
    run: () => { leaveRoom(); go(to); },
  });
  ask('Leave this match?', '', actions);
}

/** A room that would be lost by entering another one. */
async function currentRoom(): Promise<{ code: string; hosting: boolean; last: RoomRecord | null } | null> {
  const r = room.value;
  if (r) return ['lost', 'closed', 'refused'].includes(r.client.status.value) ? null : { code: r.code, hosting: !!r.host, last: null };
  const last = await lastRoom();
  return last && { code: last.code, hosting: !!last.host, last };
}

const returnTo = (last: RoomRecord | null, replace = false) => { if (room.value || (last && resumeRoom(last))) go('room', replace); };

/** Runs `next` once there is no other room to lose. */
export async function withoutRoom(next: () => void): Promise<void> {
  const cur = await currentRoom();
  if (!cur) return next();
  ask(
    cur.hosting ? `You are still hosting ${named(cur.code)}` : `You are still in ${cur.code ? named(cur.code) : 'a room'}`,
    'You can only be in one room at a time.',
    [
      { label: 'Return to that room', primary: true, run: () => returnTo(cur.last) },
      cur.hosting
        ? { label: 'Close it and continue', hint: 'Ends that room for everyone in it.', run: () => { giveUp(cur.last); next(); } }
        : { label: 'Leave it and continue', hint: 'The others can go on without you.', run: () => { giveUp(cur.last); next(); } },
    ],
  );
}

/** For invites to a room this browser is already in, including the host's own. */
export async function returnIfMine(code: string, replace = false): Promise<boolean> {
  const cur = await currentRoom();
  if (!cur || cur.code !== code) return false;
  returnTo(cur.last, replace);
  return true;
}

export async function enterRoom(broker: BrokerConfig, code: string, replace = false): Promise<void> {
  if (await returnIfMine(code, replace)) return;
  await withoutRoom(() => void joinRoom(broker, code).then(() => go('room', replace)));
}
