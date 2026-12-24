import { Peer, type DataConnection, type PeerOptions } from 'peerjs';
import type { BrokerConfig } from '../game/settings';
import { iceServers } from './ice';
import { JOIN_TIMEOUT, Link, withTimeout, type Broker } from './link';

const PREFIX = 'sudowars-';
const NO_ANSWER = 'The broker did not answer.';

function options(cfg: BrokerConfig): PeerOptions {
  const base: PeerOptions = { debug: 0, config: { iceServers: iceServers(cfg) } };
  if (!cfg.peerServer) return base;
  const u = new URL(cfg.peerServer);
  const secure = u.protocol === 'https:' || u.protocol === 'wss:';
  return { ...base, host: u.hostname, port: Number(u.port) || (secure ? 443 : 80), path: u.pathname || '/', secure };
}

const MESSAGES: Record<string, string> = {
  'peer-unavailable': 'No game found with that code. Check the code and that the host is still online.',
  'unavailable-id': 'That room code is already in use. Open a new room.',
  network: 'Lost the connection to the broker.',
  'server-error': 'The broker could not be reached.',
  'socket-error': 'The broker could not be reached.',
  'browser-incompatible': 'This browser does not support peer-to-peer connections.',
};
/** These are retried without bothering the host. */
const TRANSIENT = new Set<string>(['network', 'peer-unavailable', 'server-error', 'socket-error', 'socket-closed', 'disconnected', 'webrtc']);
const explain = (e: { type?: string; message?: string }) => MESSAGES[e.type ?? ''] ?? e.message ?? 'Connection failed.';

function wrap(conn: DataConnection): Link {
  const link = new Link((m) => conn.send(m), () => conn.close());
  conn.on('data', (d) => link.receive(d));
  conn.on('close', () => link.close());
  conn.on('error', () => link.close());
  return link;
}

const opened = (peer: Peer) =>
  new Promise<void>((resolve, reject) => {
    peer.once('open', () => resolve());
    peer.once('error', (e) => reject(new Error(explain(e))));
  });

export const peerjsBroker = (cfg: BrokerConfig): Broker => ({
  async host(room, token, onLink, onError) {
    const register = async (ms: number) => {
      const p = new Peer(PREFIX + room, { ...options(cfg), token });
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
    const reconnect = () => { if (!closed && !peer.destroyed && peer.disconnected) peer.reconnect(); };
    peer.on('connection', (conn) => conn.once('open', () => onLink(wrap(conn))));
    peer.on('disconnected', () => setTimeout(reconnect, 2000));
    peer.on('error', (e) => { if (!TRANSIENT.has(e.type)) onError(explain(e)); });
    return {
      close: () => { closed = true; peer.destroy(); },
      wake: () => {
        // The socket may look open although the network dropped it during sleep.
        if (!peer.disconnected && !peer.destroyed) peer.disconnect();
        setTimeout(reconnect, 500);
      },
    };
  },
  join(room, signal) {
    const peer = new Peer(options(cfg));
    const connect = async () => {
      await opened(peer);
      return new Promise<Link>((resolve, reject) => {
        peer.on('error', (e) => reject(new Error(explain(e))));
        const conn = peer.connect(PREFIX + room, { reliable: true, serialization: 'json' });
        const link = wrap(conn);
        link.onClose(() => peer.destroy());
        conn.once('open', () => resolve(link));
      });
    };
    return withTimeout(connect(), JOIN_TIMEOUT, 'The host did not answer. A firewall may be blocking the connection.', () => peer.destroy(), signal);
  },
});
