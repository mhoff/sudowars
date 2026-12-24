import type { BrokerConfig } from '../game/settings';
import { t } from '../i18n';
import { ask, type Action } from './common';
import { go } from './router';
import { dismissRoom, joinRoom, lastRoom, leaveRoom, resumeRoom, room, type Room, type RoomRecord } from './session';

/** Every way of leaving, closing or replacing a room goes through here, so none happens unasked. */

/** Leaves the open room, or drops a remembered one. */
function giveUp(last: RoomRecord | null): void {
  if (room.value) leaveRoom();
  else if (last) dismissRoom(last);
}

export function askToLeaveRoom(opts: { hosting: boolean; code: string; last?: RoomRecord | null; then: () => void }): void {
  const { hosting, code, last = null, then } = opts;
  const text = t().leaving;
  ask(
    hosting ? text.closeTitle(code) : text.leaveTitle(code),
    hosting ? text.closeBody : text.leaveBody,
    [{ label: hosting ? t().room.close : t().room.leave, primary: true, run: () => { giveUp(last); then(); } }],
  );
}

/** The back arrow of a room without a running match. */
export function leaveLobby({ code, host }: Room): void {
  const text = t().leaving;
  ask(text.leaveTitle(code), '', [
    { label: host ? text.keepOpen : text.stayIn, hint: text.pauseAlone, primary: true, run: () => go('multi') },
    {
      label: host ? t().room.close : t().room.leave, hint: host ? text.closeBody : text.leaveBody,
      run: () => { leaveRoom(); go('multi'); },
    },
  ]);
}

/** The one dialog for getting out of a running match, whether by back arrow, menu or browser. */
export function leaveMatch({ client, host }: Room, to = 'multi'): void {
  const st = client.state.value;
  if (!st) return;
  const paused = st.phase === 'paused';
  const alone = st.players.length < 2;
  const text = t().leaving;
  const actions: Action[] = [];
  if (client.status.value === 'open') actions.push({
    label: paused ? text.stayPaused : text.pause,
    hint: alone ? text.pauseAlone : text.pauseHint,
    primary: true,
    run: () => { if (!paused) client.pause(); go(to); },
  });
  if (host) actions.push({ label: text.end, hint: text.endHint, run: () => host.stop() });
  actions.push({
    label: host ? t().room.close : t().room.leave,
    hint: host ? (alone ? text.closeAlone : text.closeHint) : text.leaveHint,
    run: () => { leaveRoom(); go(to); },
  });
  ask(text.matchTitle, '', actions);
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
  const text = t().leaving;
  ask(
    cur.hosting ? text.stillHosting(cur.code) : text.stillIn(cur.code),
    text.oneRoom,
    [
      { label: text.returnToRoom, primary: true, run: () => returnTo(cur.last) },
      cur.hosting
        ? { label: text.closeAndGo, hint: text.closeAndGoHint, run: () => { giveUp(cur.last); next(); } }
        : { label: text.leaveAndGo, hint: text.leaveBody, run: () => { giveUp(cur.last); next(); } },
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
