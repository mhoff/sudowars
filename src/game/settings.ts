import { effect, signal } from '@preact/signals';
import type { Language } from '../i18n';
import { load, save } from './storage';

export type BrokerKind = 'peerjs' | 'nostr' | 'mqtt' | 'torrent' | 'manual' | 'local';

export interface BrokerConfig {
  kind: BrokerKind;
  /** Self-hosted PeerServer as a URL, e.g. https://example.org:9000/myapp. Empty uses the public one. */
  peerServer: string;
  /** Relay, MQTT broker or tracker URLs per strategy. Empty uses the library defaults. */
  relays: Record<'nostr' | 'mqtt' | 'torrent', string[]>;
  stun: string[];
  turnUrl: string;
  turnUser: string;
  turnPass: string;
}

export interface Settings {
  name: string;
  /** 'auto' follows the device. */
  language: 'auto' | Language;
  theme: 'auto' | 'light' | 'dark';
  /** Mark wrong entries as soon as they are made. */
  showMistakes: boolean;
  tidyNotes: boolean;
  /** Pick a digit first, then tap the cells it goes in. */
  digitFirst: boolean;
  broker: BrokerConfig;
}

export const DEFAULT_BROKER: BrokerConfig = {
  kind: 'peerjs',
  peerServer: '',
  relays: { nostr: [], mqtt: [], torrent: [] },
  stun: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'],
  turnUrl: '', turnUser: '', turnPass: '',
};

const DEFAULTS: Settings = {
  name: '', language: 'auto', theme: 'auto', showMistakes: true, tidyNotes: true, digitFirst: false, broker: DEFAULT_BROKER,
};

const stored = load<Partial<Settings>>('settings', {});
export const settings = signal<Settings>({
  ...DEFAULTS, ...stored, broker: { ...DEFAULT_BROKER, ...stored.broker },
});

export const updateSettings = (patch: Partial<Settings>) => (settings.value = { ...settings.value, ...patch });
export const updateBroker = (patch: Partial<BrokerConfig>) =>
  updateSettings({ broker: { ...settings.value.broker, ...patch } });

effect(() => { save('settings', settings.value); });
effect(() => {
  const { theme } = settings.value;
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
});
