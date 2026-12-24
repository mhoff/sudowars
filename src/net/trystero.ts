import type { JoinRoom } from '@trystero-p2p/core';
import type { BrokerConfig } from '../game/settings';
import { AppError } from '../errors';
import { iceServers } from './ice';
import { JOIN_TIMEOUT, Link, withTimeout, type Broker } from './link';

type Strategy = 'nostr' | 'mqtt' | 'torrent';

/** Loaded on demand: most players only ever use one of these. */
const LOADERS: Record<Strategy, () => Promise<{ joinRoom: JoinRoom; getRelaySockets: () => Record<string, WebSocket | undefined> }>> = {
  nostr: () => import('@trystero-p2p/nostr'),
  mqtt: () => import('@trystero-p2p/mqtt'),
  torrent: () => import('@trystero-p2p/torrent'),
};

const I_AM_HOST = 'host';

/** Rejoining a room before the last visit has ended would return the old, closing room. */
let leaving: Promise<unknown> = Promise.resolve();

async function open(strategy: Strategy, cfg: BrokerConfig, room: string) {
  await leaving;
  const { joinRoom, getRelaySockets } = await LOADERS[strategy]();
  const urls = cfg.relays[strategy].filter(Boolean);
  const r = joinRoom(
    {
      appId: 'sudowars',
      password: room, // encrypts the handshake that passes through public relays
      rtcConfig: { iceServers: iceServers(cfg) },
      ...(urls.length ? { relayConfig: { urls } } : {}),
    },
    room,
  );
  let left = false;
  const leave = () => {
    if (left) return;
    left = true;
    leaving = Promise.allSettled([leaving, r.leave()]);
  };
  const online = () => Object.values(getRelaySockets()).some((s) => s?.readyState === WebSocket.OPEN);
  return { r, action: r.makeAction<string>('msg'), leave, online };
}

/** Everyone in a relay room connects to everyone; only links to the host carry game traffic. */
export const trysteroBroker = (strategy: Strategy, cfg: BrokerConfig): Broker => ({
  async host(room, _token, onLink) {
    const { r, action, leave } = await open(strategy, cfg, room);
    const links = new Map<string, Link>();
    action.onMessage((data, { peerId }) => links.get(peerId)?.receive(JSON.parse(data)));
    r.onPeerLeave(({ peerId }) => links.get(peerId)?.close());
    r.onPeerJoin(({ peerId }) => {
      const link = new Link(
        (m) => void action.send(JSON.stringify(m), { target: peerId }).catch(() => link.close()),
        () => links.delete(peerId),
      );
      links.set(peerId, link);
      void action.send(I_AM_HOST, { target: peerId }).catch(() => link.close());
      onLink(link);
    });
    return { close: () => { [...links.values()].forEach((l) => l.close()); leave(); } };
  },
  async join(room, signal, { reached } = {}) {
    const { r, action, leave, online } = await open(strategy, cfg, room);
    if (signal.aborted) {
      leave();
      throw new AppError('cancelled');
    }
    const found = new Promise<Link>((resolve) => {
      let host = '';
      let link: Link | null = null;
      action.onMessage((data, { peerId }) => {
        if (!link && data === I_AM_HOST) {
          host = peerId;
          const l = new Link(
            (m) => void action.send(JSON.stringify(m), { target: host }).catch(() => l.close()),
            leave,
          );
          link = l;
          resolve(l);
        } else if (peerId === host && data !== I_AM_HOST) link?.receive(JSON.parse(data));
      });
      r.onPeerLeave(({ peerId }) => peerId === host && link?.close());
    });
    const watch = setInterval(() => { if (online()) { clearInterval(watch); reached?.(); } }, 500);
    return withTimeout(found, JOIN_TIMEOUT, 'notOnRelays', leave, signal).finally(() => clearInterval(watch));
  },
});
