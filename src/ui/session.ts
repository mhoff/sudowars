import { signal } from '@preact/signals';
import { generateAsync } from '../engine/generate-async';
import { randomCode } from '../engine/rng';
import { settings, type BrokerConfig } from '../game/settings';
import { messageOf } from '../errors';
import { errorText, t } from '../i18n';
import { load, remove, save } from '../game/storage';
import { MatchClient } from '../match/client';
import { MatchHost, type HostSave } from '../match/host';
import { HELPERS, type MatchConfig } from '../match/protocol';
import { isOnline } from '../net/online';
import { openBroker } from '../net/brokers';
import { loopback, type HostEndpoint, type Link } from '../net/link';

/** The room this window is in. Only one at a time. */
export interface Room {
  /** Matches the key of the room's record. */
  key: string;
  client: MatchClient;
  host: MatchHost | null;
  /** Empty when players pair without a broker. */
  code: string;
  broker: BrokerConfig;
  endpoint: HostEndpoint | null;
  /** Put into words when shown, so it follows the language. */
  error: (() => string) | null;
}

export const room = signal<Room | null>(null);

// ---- Remembering the room ---------------------------------------------------

/** What it takes to return to a room after a reload, a closed tab or a killed app. */
export interface RoomRecord {
  /** Identifies the player to the host, so they get their seat back. */
  key: string;
  code: string;
  broker: BrokerConfig;
  /** Present on the hosting device only. */
  host?: { token: string; save: HostSave };
  at: number;
}

const MAX_AGE = 12 * 3600_000;

/**
 * Kept twice: per window, so two windows of one browser do not mix up their
 * rooms on reload, and per browser, for when the window itself is gone.
 */
let record: RoomRecord | null = null;

function remember(next: RoomRecord): void {
  movedRoom.value = null;
  record = { ...next, at: Date.now() };
  save('room', record, sessionStorage);
  save('room', record);
}

function forget(key: string): void {
  if (record?.key === key) record = null;
  for (const area of [sessionStorage, localStorage])
    if (load<RoomRecord | null>('room', null, area)?.key === key) remove('room', area);
  remove('own.' + key);
  if (movedRoom.value?.key === key) movedRoom.value = null;
  windows?.postMessage({ left: key });
}

const usable = (r: RoomRecord | null) => (r?.key && r.broker?.kind && Date.now() - r.at < MAX_AGE ? r : null);

// Windows of one browser ask each other before taking over a room, so it is never hosted twice.
const windows = 'BroadcastChannel' in globalThis ? new BroadcastChannel('sudowars-windows') : null;
let answered: ((key: string) => void) | null = null;
if (windows) windows.onmessage = ({ data }) => {
  if (data.ask && record?.key === data.ask) windows.postMessage({ here: data.ask });
  if (data.here) answered?.(data.here);
  if (data.taken) letGo(data.taken);
  // Left for good over there, so there is nothing to continue here.
  if (data.left && movedRoom.value?.key === data.left) movedRoom.value = null;
};

/**
 * The room this window was in until another one took it over. It must not go back on its own:
 * the two would take the room from each other forever.
 */
export const movedRoom = signal<RoomRecord | null>(null);

function letGo(key: string): void {
  const own = record ?? load<RoomRecord | null>('room', null, sessionStorage);
  if (own?.key !== key) return;
  record = null;
  remove('room', sessionStorage);
  if (!room.value) return;
  movedRoom.value = own;
  close(room.value, true);
}

/** Takes the room back at the player's request, as the other window left it. */
export function bringBack(): void {
  const own = movedRoom.value;
  if (!own) return;
  const latest = load<RoomRecord | null>('room', null);
  resumeRoom(latest?.key === own.key ? latest : own);
}

function openElsewhere(key: string): Promise<boolean> {
  if (!windows) return Promise.resolve(false);
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(false), 400);
    answered = (k) => { if (k === key) { clearTimeout(t); resolve(true); } };
    windows.postMessage({ ask: key });
  });
}

/** A room this browser was in and has not left, unless another window has it open. */
export async function lastRoom(): Promise<RoomRecord | null> {
  const own = usable(load<RoomRecord | null>('room', null, sessionStorage));
  if (own) return own;
  const shared = usable(load<RoomRecord | null>('room', null));
  return shared && !(await openElsewhere(shared.key)) ? shared : null;
}

/** Returns to a remembered room. False if there is nothing to return to. */
export function resumeRoom(r: RoomRecord): boolean {
  if (room.value) return true;
  if (!r.host && !r.code) { forget(r.key); return false; } // manual pairing needs a new invite
  movedRoom.value = null;
  windows?.postMessage({ taken: r.key });
  save('key', r.key, sessionStorage);
  if (r.host) void startHost(r.broker, r.code, r.host.token, r.key, r.host.save);
  else startGuest(r.broker, r.code, r.key, true);
  return true;
}

// ---- Opening, joining and leaving ---------------------------------------------

function playerKey(): string {
  const key = load('key', '', sessionStorage) || randomCode(20);
  save('key', key, sessionStorage);
  return key;
}

const DEFAULT_CONFIG: MatchConfig = {
  mode: 'claim', shape: 'classic', n: 9, difficulty: 'medium', penalty: 1, lockout: 3, showMistakes: true, ...HELPERS,
};
export const saveConfig = (c: MatchConfig) => save('match', c);

const name = () => settings.value.name.trim();
const patch = (host: MatchHost, change: Partial<Room>) => { if (room.value?.host === host) room.value = { ...room.value, ...change }; };

async function startHost(broker: BrokerConfig, code: string, token: string, key: string, saved?: HostSave): Promise<void> {
  const config = { ...DEFAULT_CONFIG, ...load<Partial<MatchConfig>>('match', {}) };
  const host = new MatchHost(config, (req, signal) => generateAsync(req, undefined, signal), saved);
  const listen = async () =>
    code ? (await openBroker(broker)).host(code, token, (l) => host.addLink(l), (error) => patch(host, { error: error ? () => t().room.notReachable(errorText(error)) : null })) : null;

  let endpoint: HostEndpoint | null = null;
  if (!saved) {
    try { endpoint = await listen(); }
    catch (e) { host.dispose(); throw e; }
  }
  const client = new MatchClient(async () => {
    const [a, b] = loopback();
    host.addLink(a);
    return b;
  }, { key, name: name(), canReconnect: true });
  room.value = { key, client, host, code, broker, endpoint, error: null };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const store = () => {
    clearTimeout(timer);
    timer = undefined;
    if (room.value?.host === host) remember({ key, code, broker, host: { token, save: host.save() }, at: 0 });
  };
  host.onChange = () => { timer ??= setTimeout(store, 50); };
  store();

  // A returning host can play on at once while the way back in for the others is reopened.
  for (let wait = 1000; saved && code && room.value?.host === host; wait = Math.min(wait * 2, 60_000)) {
    try {
      endpoint = await listen();
      if (room.value?.host === host) patch(host, { endpoint, error: null });
      else endpoint?.close();
      return;
    } catch (e) {
      patch(host, { error: () => t().room.notReachable(errorText(messageOf(e))) });
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

export async function hostRoom(broker: BrokerConfig): Promise<void> {
  leaveRoom();
  await startHost(broker, broker.kind === 'manual' ? '' : randomCode(6), randomCode(24), playerKey());
}

function startGuest(broker: BrokerConfig, code: string, key: string, returning: boolean): void {
  const client = new MatchClient(async (signal, opts) => (await openBroker(broker)).join(code, signal, opts), { key, name: name(), canReconnect: true, returning, isOnline: broker.kind === 'local' ? undefined : isOnline });
  room.value = { key, client, host: null, code, broker, endpoint: null, error: null };
  // Only a room that let us in is worth coming back to.
  client.status.subscribe((s) => {
    if (s === 'open') remember({ key, code, broker, at: 0 });
    else if (s === 'closed' || s === 'refused') forget(key);
  });
}

export async function joinRoom(broker: BrokerConfig, code: string): Promise<void> {
  const last = await lastRoom();
  // Opening the invite again is a common way to come back, so keep the seat.
  const key = last && !last.host && last.code === code ? last.key : null;
  if (room.value) close(room.value);
  if (key) save('key', key, sessionStorage);
  startGuest(broker, code, key ?? playerKey(), false);
}

export function joinLink(broker: BrokerConfig, link: Link): void {
  if (room.value) close(room.value);
  const key = playerKey();
  const client = new MatchClient(async () => link, { key, name: name(), canReconnect: false });
  room.value = { key, client, host: null, code: '', broker, endpoint: null, error: null };
}

function close(r: Room, moved = false): void {
  if (room.value === r) room.value = null;
  r.client.dispose(moved);
  r.host?.dispose(moved);
  // Let the goodbyes out before the connections go.
  setTimeout(() => r.endpoint?.close(), 300);
}

/** Leaves for good: nothing is kept to return to. */
export function leaveRoom(): void {
  const r = room.value;
  // After a reload there is no record in memory until the host lets us back in, but there is a stored one.
  const key = r?.key ?? record?.key;
  if (r) close(r);
  if (key) forget(key);
}

export function dismissRoom(r: RoomRecord): void { forget(r.key); }

// ---- Coming back from the background ----------------------------------------------

let hiddenAt = 0;
const wake = () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const r = room.value;
  if (!r) return;
  r.client.wake();
  if (Date.now() - hiddenAt > 15_000) r.endpoint?.wake?.();
};
document.addEventListener('visibilitychange', wake);
addEventListener('pageshow', wake);
addEventListener('online', () => { hiddenAt = 0; wake(); });
// Do not wait for the silence to be noticed.
addEventListener('offline', () => room.value?.client.wake());
