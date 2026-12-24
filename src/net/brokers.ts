import { signal } from '@preact/signals';
import { DEFAULT_BROKER, type BrokerConfig, type BrokerKind } from '../game/settings';
import { AppError } from '../errors';
import type { Broker } from './link';

/** In the order they are offered. Names and descriptions are in src/i18n. */
export const BROKERS: BrokerKind[] = ['peerjs', 'nostr', 'mqtt', 'torrent', 'manual', 'local'];

const isLoopback = (host: string) => /^(localhost$|127\.|\[::1\]$)/.test(host);

/** Where invites point. Null means this address only works on this device. */
export const inviteBase = signal<string | null>(isLoopback(location.hostname) ? null : location.origin + location.pathname);

/** At localhost, asks the local server (see vite.config.ts) for its network address. */
export async function findInviteBase(): Promise<void> {
  if (!isLoopback(location.hostname)) return;
  try {
    const { url } = await (await fetch('./lan.json', { cache: 'no-store' })).json();
    inviteBase.value = typeof url === 'string' ? url : null;
  } catch { inviteBase.value = null; }
}

const base = () => inviteBase.value ?? location.origin + location.pathname;

/** A broker on this computer needs the network address too. */
function reachable(server: string): string {
  const u = new URL(server);
  if (!inviteBase.value || !isLoopback(u.hostname)) return server;
  u.hostname = new URL(inviteBase.value).hostname;
  return u.href;
}

export async function openBroker(cfg: BrokerConfig): Promise<Broker> {
  if (!window.isSecureContext && (cfg.kind === 'nostr' || cfg.kind === 'mqtt' || cfg.kind === 'torrent'))
    throw new AppError('needsHttps');
  switch (cfg.kind) {
    case 'peerjs': return (await import('./peerjs')).peerjsBroker(cfg);
    case 'nostr': case 'mqtt': case 'torrent': return (await import('./trystero')).trysteroBroker(cfg.kind, cfg);
    case 'local': return (await import('./local')).localBroker;
    case 'manual': throw new AppError('noRoomCodes');
  }
}

/** Invites carry the broker so guests need no setup. TURN credentials are deliberately left out. */
export function inviteLink(cfg: BrokerConfig, room: string): string {
  const q = new URLSearchParams({ via: cfg.kind, room });
  if (cfg.kind === 'peerjs' && cfg.peerServer) q.set('server', reachable(cfg.peerServer));
  if (cfg.kind === 'nostr' || cfg.kind === 'mqtt' || cfg.kind === 'torrent')
    cfg.relays[cfg.kind].forEach((u) => q.append('relay', u));
  return `${cfg.kind === 'local' ? location.origin + location.pathname : base()}#/join?${q}`;
}

/** A link into the app that works on other devices where possible. */
export const appLink = (path: string) => `${base()}#/${path}`;

export const offerLink = (offer: string) => `${base()}#/join?via=manual&offer=${offer}`;

/** Combines the broker named in an invite with this device's own ICE settings. */
export function brokerFromInvite(q: URLSearchParams, own: BrokerConfig): BrokerConfig {
  const kind = BROKERS.find((b) => b === q.get('via'));
  if (!kind) return own;
  const cfg: BrokerConfig = { ...own, kind, peerServer: '', relays: { ...DEFAULT_BROKER.relays } };
  const server = q.get('server');
  if (kind === 'peerjs' && server && URL.canParse(server)) cfg.peerServer = server;
  if (kind === 'nostr' || kind === 'mqtt' || kind === 'torrent')
    cfg.relays[kind] = q.getAll('relay').filter((u) => /^wss?:\/\//.test(u) && URL.canParse(u)).slice(0, 10);
  return cfg;
}
