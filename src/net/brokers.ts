import { signal } from '@preact/signals';
import { DEFAULT_BROKER, type BrokerConfig, type BrokerKind } from '../game/settings';
import type { Broker } from './link';

export const BROKERS: { kind: BrokerKind; name: string; about: string }[] = [
  { kind: 'peerjs', name: 'PeerJS', about: 'Fastest to connect. Uses the public PeerJS server or your own.' },
  { kind: 'nostr', name: 'Nostr relays', about: 'No single server. Handshakes go through public relays.' },
  { kind: 'mqtt', name: 'MQTT', about: 'Handshakes go through any MQTT broker with WebSocket support.' },
  { kind: 'torrent', name: 'BitTorrent trackers', about: 'Handshakes go through WebTorrent trackers.' },
  { kind: 'manual', name: 'No broker', about: 'Swap codes by QR or chat. Works offline on a shared network, hotspot or Bluetooth tethering.' },
  { kind: 'local', name: 'This browser', about: 'Two windows on one device.' },
];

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
    throw new Error('This connection type needs HTTPS. Use PeerJS or “No broker” instead.');
  switch (cfg.kind) {
    case 'peerjs': return (await import('./peerjs')).peerjsBroker(cfg);
    case 'nostr': case 'mqtt': case 'torrent': return (await import('./trystero')).trysteroBroker(cfg.kind, cfg);
    case 'local': return (await import('./local')).localBroker;
    case 'manual': throw new Error('Manual pairing has no room codes.');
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

export const offerLink = (offer: string) => `${base()}#/join?via=manual&offer=${offer}`;

/** Combines the broker named in an invite with this device's own ICE settings. */
export function brokerFromInvite(q: URLSearchParams, own: BrokerConfig): BrokerConfig {
  const kind = BROKERS.find((b) => b.kind === q.get('via'))?.kind;
  if (!kind) return own;
  const cfg: BrokerConfig = { ...own, kind, peerServer: '', relays: { ...DEFAULT_BROKER.relays } };
  const server = q.get('server');
  if (kind === 'peerjs' && server && URL.canParse(server)) cfg.peerServer = server;
  if (kind === 'nostr' || kind === 'mqtt' || kind === 'torrent')
    cfg.relays[kind] = q.getAll('relay').filter((u) => /^wss?:\/\//.test(u) && URL.canParse(u)).slice(0, 10);
  return cfg;
}
