import { randomCode } from '../engine/rng';
import { JOIN_TIMEOUT, Link, withTimeout, type Broker } from './link';

interface Frame { from: string; to: string; kind: 'join' | 'open' | 'data' | 'close'; data?: unknown }

/** Connects windows of the same browser. Handy for sharing one screen and for testing. */
export const localBroker: Broker = {
  async host(room, _token, onLink) {
    const ch = new BroadcastChannel('sudowars.' + room);
    const links = new Map<string, Link>();
    const post = (to: string, kind: Frame['kind'], data?: unknown) => ch.postMessage({ from: 'host', to, kind, data } satisfies Frame);
    ch.onmessage = (e: MessageEvent<Frame>) => {
      const { from, to, kind, data } = e.data;
      if (to !== 'host') return;
      if (kind === 'join' && !links.has(from)) {
        const link = new Link((m) => post(from, 'data', m), () => { links.delete(from); post(from, 'close'); });
        links.set(from, link);
        post(from, 'open');
        onLink(link);
      } else if (kind === 'data') links.get(from)?.receive(data);
      else if (kind === 'close') links.get(from)?.close();
    };
    return { close: () => { [...links.values()].forEach((l) => l.close()); ch.close(); } };
  },
  join(room, signal, { reached } = {}) {
    reached?.(); // there is nothing in between
    const id = randomCode(12);
    const ch = new BroadcastChannel('sudowars.' + room);
    const post = (kind: Frame['kind'], data?: unknown) => ch.postMessage({ from: id, to: 'host', kind, data } satisfies Frame);
    const opened = new Promise<Link>((resolve) => {
      const link = new Link((m) => post('data', m), () => { post('close'); ch.close(); });
      ch.onmessage = (e: MessageEvent<Frame>) => {
        if (e.data.to !== id) return;
        if (e.data.kind === 'open') resolve(link);
        else if (e.data.kind === 'data') link.receive(e.data.data);
        else if (e.data.kind === 'close') link.close();
      };
      post('join');
    });
    return withTimeout(opened, JOIN_TIMEOUT / 6, 'noWindow', () => ch.close(), signal);
  },
};
