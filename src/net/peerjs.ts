import { Peer, type DataConnection, type PeerOptions } from 'peerjs';
import type { BrokerConfig } from '../game/settings';
import { AppError, type ErrorCode } from '../errors';
import { iceServers } from './ice';
import { mayConnect } from './pace';
import { JOIN_TIMEOUT, Link, withTimeout, type Broker } from './link';

const PREFIX = 'sudowars-';
/** Calls overlap, so that slow connections get time to open while newer ones are tried. */
const CALL_AGAIN = 2500;
const MAX_CALLS = 5;
/** Browsers hold back connections to a server that refused them before, so hanging up early makes it worse. */
const BROKER_TIMEOUT = 20_000;
/** Pauses before a host signs in again after losing the server. */
const SIGN_IN_AGAIN = [2000, 5000, 15_000, 30_000, 60_000];
const NO_ANSWER = 'brokerSilent' satisfies ErrorCode;

function options(cfg: BrokerConfig): PeerOptions {
  const base: PeerOptions = { debug: 0, config: { iceServers: iceServers(cfg) } };
  if (!cfg.peerServer) return base;
  const u = new URL(cfg.peerServer);
  const secure = u.protocol === 'https:' || u.protocol === 'wss:';
  return { ...base, host: u.hostname, port: Number(u.port) || (secure ? 443 : 80), path: u.pathname || '/', secure };
}

const CODES: Record<string, ErrorCode> = {
  'peer-unavailable': 'noSuchRoom',
  'unavailable-id': 'codeInUse',
  network: 'brokerLost',
  'server-error': 'brokerUnreachable',
  'socket-error': 'brokerUnreachable',
  'browser-incompatible': 'noWebRtc',
};
/** These are retried without bothering the host. */
const TRANSIENT = new Set<string>(['network', 'peer-unavailable', 'server-error', 'socket-error', 'socket-closed', 'disconnected', 'webrtc']);
const explain = (e: { type?: string; message?: string }) => CODES[e.type ?? ''] ?? (e.message || ('connectionFailed' satisfies ErrorCode));

function wrap(conn: DataConnection): Link {
  const link = new Link((m) => conn.send(m), () => conn.close());
  conn.on('data', (d) => link.receive(d));
  conn.on('close', () => link.close());
  conn.on('error', () => link.close());
  return link;
}

/** Every connection to the server starts here or in `reconnect`, so that none goes uncounted. */
function newPeer(cfg: BrokerConfig, id?: string, token?: string): Peer {
  if (!mayConnect(serverOf(cfg))) throw new AppError('brokerBusy');
  return id ? new Peer(id, { ...options(cfg), token }) : new Peer(options(cfg));
}
const serverOf = (cfg: BrokerConfig) => cfg.peerServer || 'peerjs';

const opened = (peer: Peer) =>
  new Promise<void>((resolve, reject) => {
    peer.once('open', () => resolve());
    peer.once('error', (e) => reject(new Error(explain(e))));
  });

export const peerjsBroker = (cfg: BrokerConfig): Broker => ({
  async host(room, token, onLink, onError) {
    const register = async (ms: number) => {
      const p = newPeer(cfg, PREFIX + room, token);
      await withTimeout(opened(p), ms, NO_ANSWER, () => p.destroy());
      return p;
    };
    // If the server still holds this host's previous connection, it accepts the new one
    // without confirming it. Hanging up clears the old entry, so the second try is clean.
    const peer = await register(4000).catch((e: Error) => {
      if (e.message !== NO_ANSWER) throw e;
      return register(JOIN_TIMEOUT);
    });
    let closed = false;
    // Players already connected do not need the broker, but new and returning ones do.
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reconnect = () => {
      clearTimeout(timer);
      if (closed || peer.destroyed || !peer.disconnected) return;
      if (mayConnect(serverOf(cfg))) peer.reconnect();
      else later();
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(reconnect, SIGN_IN_AGAIN[Math.min(failures++, SIGN_IN_AGAIN.length - 1)]);
      // Once is a hiccup. After that, the host should know that nobody can find the room.
      if (failures > 1) onError('brokerUnreachable' satisfies ErrorCode);
    };
    peer.on('open', () => { failures = 0; onError(''); });
    peer.on('connection', (conn) => conn.once('open', () => onLink(wrap(conn))));
    peer.on('disconnected', () => { if (!closed) later(); });
    peer.on('error', (e) => { if (!TRANSIENT.has(e.type)) onError(explain(e)); });
    return {
      close: () => { closed = true; clearTimeout(timer); peer.destroy(); },
      wake: () => {
        if (peer.disconnected) return reconnect();
        // The socket may look open although the network dropped it during sleep.
        if (!peer.destroyed) peer.disconnect();
        clearTimeout(timer);
        timer = setTimeout(reconnect, 500);
        failures = 0;
      },
    };
  },
  join(room, signal, { returning = false, reached } = {}) {
    let peer: Peer;
    try { peer = newPeer(cfg); } catch (e) { return Promise.reject(e); }
    const connect = async () => {
      await withTimeout(opened(peer), BROKER_TIMEOUT, NO_ANSWER);
      reached?.();
      return new Promise<Link>((resolve, reject) => {
        const calls: Link[] = [];
        let timer: ReturnType<typeof setTimeout> | undefined;
        let answered = false;
        const call = () => {
          if (answered || peer.destroyed) return;
          const conn = peer.connect(PREFIX + room, { reliable: true, serialization: 'json' });
          const link = wrap(conn);
          calls.push(link);
          if (calls.length > MAX_CALLS) calls.shift()!.close();
          conn.once('open', () => {
            if (answered) return link.close();
            answered = true;
            clearTimeout(timer);
            calls.forEach((l) => l !== link && l.close());
            link.onClose(() => peer.destroy());
            resolve(link);
          });
          // A call made while the host's phone sleeps is never answered, even once it wakes up.
          if (returning) timer = setTimeout(call, CALL_AGAIN);
        };
        peer.on('error', (e) => {
          if (returning && e.type === 'peer-unavailable') return; // the next call may get through
          clearTimeout(timer);
          reject(new Error(explain(e)));
        });
        peer.on('close', () => clearTimeout(timer));
        call();
      });
    };
    return withTimeout(connect(), JOIN_TIMEOUT, 'hostSilent', () => peer.destroy(), signal);
  },
});
