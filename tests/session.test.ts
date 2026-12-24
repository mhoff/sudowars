import { afterAll, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const area = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  vi.stubGlobal('localStorage', area());
  vi.stubGlobal('sessionStorage', area());
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('location', new URL('https://example.org/'));
  vi.stubGlobal('navigator', { languages: ['en'], onLine: true });
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, documentElement: { dataset: {} }, querySelector: () => null });
});

import { DEFAULT_BROKER } from '../src/game/settings';
import { load, save } from '../src/game/storage';
import { bringBack, lastRoom, leaveRoom, movedRoom, resumeRoom, room, type RoomRecord } from '../src/ui/session';

/** Stands in for a second window of the same browser. */
const other = new BroadcastChannel('sudowars-windows');
const heard: { taken?: string; ask?: string }[] = [];
let holding = '';
other.onmessage = (e) => {
  const data = (e as MessageEvent).data;
  heard.push(data);
  if (data.taken) holding = '';
  if (data.ask && data.ask === holding) other.postMessage({ here: holding });
};
const settle = () => new Promise((r) => setTimeout(r, 50));
afterAll(() => { room.value?.client.dispose(); other.close(); });

it('stays out of a room that another window took over, until the player asks for it', async () => {
  const record: RoomRecord = { key: 'k'.repeat(20), code: 'ABC234', broker: { ...DEFAULT_BROKER, kind: 'local' }, at: Date.now() };
  save('room', record, sessionStorage);
  save('room', record);
  expect(resumeRoom((await lastRoom())!)).toBe(true);
  await settle();
  expect(heard).toContainEqual({ taken: record.key });

  holding = record.key;
  other.postMessage({ taken: record.key });
  await settle();
  expect(room.value).toBeNull();
  expect(movedRoom.value?.key).toBe(record.key);
  // This is what the room page asks before it goes back in by itself.
  expect(load('room', null, sessionStorage)).toBeNull();
  expect(await lastRoom()).toBeNull();

  bringBack();
  await settle();
  expect(room.value?.code).toBe('ABC234');
  expect(movedRoom.value).toBeNull();
  expect(holding).toBe('');
});

it('forgets a room that is left before the host has answered', async () => {
  // The state right after a reload: a stored record, and no answer from the host yet.
  const record: RoomRecord = { key: 'r'.repeat(20), code: 'DEF567', broker: { ...DEFAULT_BROKER, kind: 'local' }, at: Date.now() };
  room.value?.client.dispose();
  room.value = null;
  save('room', record, sessionStorage);
  save('room', record);
  resumeRoom(record);
  expect(room.peek()?.client.status.value).toBe('retrying');
  leaveRoom();
  expect(load('room', null, sessionStorage)).toBeNull();
  expect(load('room', null)).toBeNull();
  expect(await lastRoom()).toBeNull();
});

it('does not offer to continue a room that was left in the other window', async () => {
  const record: RoomRecord = { key: 'm'.repeat(20), code: 'GHJ234', broker: { ...DEFAULT_BROKER, kind: 'local' }, at: Date.now() };
  save('room', record, sessionStorage);
  resumeRoom(record);
  other.postMessage({ taken: record.key });
  await settle();
  expect(movedRoom.value?.key).toBe(record.key);
  other.postMessage({ left: record.key });
  await settle();
  expect(movedRoom.value).toBeNull();
});
