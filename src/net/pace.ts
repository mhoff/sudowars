import { load, save } from '../game/storage';

/** At most so many connections within so many milliseconds. Normal use stays far below this. */
const LIMITS: [count: number, within: number][] = [[8, 60_000], [30, 600_000]];

/**
 * Counts a new connection to a server, or says no. Public servers shut out a whole network for an
 * hour or so after too many of them. This holds for all windows together and across reloads, so
 * that no mistake elsewhere in the app can cause that.
 */
export function mayConnect(server: string): boolean {
  const now = Date.now();
  const all = load<Record<string, number[]>>('connections', {});
  const recent = (all[server] ?? []).filter((t) => t <= now && now - t < 600_000);
  if (LIMITS.some(([count, within]) => recent.filter((t) => now - t < within).length >= count)) return false;
  save('connections', { ...all, [server]: [...recent, now] });
  return true;
}
