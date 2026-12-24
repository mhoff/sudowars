import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { peers, FakePeer, stored } = vi.hoisted(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
  class Emitter {
    private on_: Record<string, ((x?: unknown) => void)[]> = {};
    on(type: string, fn: (x?: unknown) => void) { (this.on_[type] ??= []).push(fn); return this; }
    once(type: string, fn: (x?: unknown) => void) { return this.on(type, fn); }
    emit(type: string, x?: unknown) { this.on_[type]?.forEach((f) => f(x)); }
  }
  class Conn extends Emitter {
    closed = false;
    send() {}
    close() { this.closed = true; }
  }
  const peers: FakePeer[] = [];
  class FakePeer extends Emitter {
    calls: Conn[] = [];
    destroyed = false;
    disconnected = false;
    signIns = 0;
    reconnect() { this.signIns++; this.emit('disconnected'); }
    constructor() { super(); peers.push(this); setTimeout(() => this.emit('open'), 100); }
    connect() { const c = new Conn(); this.calls.push(c); return c; }
    destroy() { this.destroyed = true; this.emit('close'); }
  }
  return { peers, FakePeer, stored };
});
vi.mock('peerjs', () => ({ Peer: FakePeer }));

import type { BrokerConfig } from '../src/game/settings';
import { peerjsBroker } from '../src/net/peerjs';

const BROKER: BrokerConfig = { kind: 'peerjs', peerServer: '', relays: { nostr: [], mqtt: [], torrent: [] }, stun: [], turnUrl: '', turnUser: '', turnPass: '' };
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const join = (returning: boolean) => {
  const link = peerjsBroker(BROKER).join('ABC234', new AbortController().signal, { returning });
  link.catch(() => {});
  return { link, peer: peers.at(-1)! };
};
beforeEach(() => { peers.length = 0; stored.clear(); vi.useFakeTimers(); });
afterEach(() => void vi.useRealTimers());

it('keeps calling a host whose device is asleep, and takes the first call that is answered', async () => {
  const { link, peer } = join(true);
  await tick(200);
  peer.emit('error', { type: 'peer-unavailable' });
  await tick(9000);
  expect(peers.length).toBe(1); // over one connection to the broker
  expect(peer.calls.length).toBe(4);
  peer.calls[3].emit('open');
  const l = await link;
  expect(l.closed).toBe(false);
  expect(peer.calls.map((c) => c.closed)).toEqual([true, true, true, false]);
  await tick(20_000);
  expect(peer.calls.length).toBe(4);
  l.close();
  expect(peer.destroyed).toBe(true);
});

it('gives up in the end, so that a fresh start is possible, and never piles up calls', async () => {
  const { link, peer } = join(true);
  await tick(29_000);
  expect(peer.calls.filter((c) => !c.closed).length).toBeLessThanOrEqual(5);
  await tick(2000);
  await expect(link).rejects.toThrow('hostSilent');
  const { length } = peer.calls;
  await tick(20_000);
  expect(peer.calls.length).toBe(length);
});

it('reports a wrong code on a first visit right away', async () => {
  const { link, peer } = join(false);
  await tick(200);
  peer.emit('error', { type: 'peer-unavailable' });
  await expect(link).rejects.toThrow('noSuchRoom');
  expect(peer.calls.length).toBe(1);
});

it('lets a host sign in again ever more slowly, and says so when it keeps failing', async () => {
  const errors: string[] = [];
  const hosting = peerjsBroker(BROKER).host('ABC234', 'token', () => {}, (e) => errors.push(e));
  await tick(200);
  const endpoint = await hosting;
  const peer = peers[0];
  peer.disconnected = true;
  peer.emit('disconnected');
  await tick(10 * 60_000);
  expect(peer.signIns).toBeGreaterThan(8);
  expect(peer.signIns).toBeLessThan(16);
  expect(errors.at(-1)).toBe('brokerUnreachable');
  peer.disconnected = false;
  peer.emit('open');
  expect(errors.at(-1)).toBe('');
  endpoint.close();
  const { signIns } = peer;
  await tick(5 * 60_000);
  expect(peer.signIns).toBe(signIns);
});
