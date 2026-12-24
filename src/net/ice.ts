import type { BrokerConfig } from '../game/settings';

export function iceServers(cfg: BrokerConfig): RTCIceServer[] {
  const out: RTCIceServer[] = cfg.stun.filter(Boolean).map((urls) => ({ urls }));
  if (cfg.turnUrl) out.push({ urls: cfg.turnUrl, username: cfg.turnUser, credential: cfg.turnPass });
  return out;
}
