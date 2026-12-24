import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
});
import { mayConnect } from '../src/net/pace';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('stops a runaway loop from flooding a server, and lets normal use through', () => {
  let made = 0;
  for (let i = 0; i < 36_000; i++) { if (mayConnect('a')) made++; vi.advanceTimersByTime(100); } // ten a second, for an hour
  expect(made).toBeLessThanOrEqual(6 * 30 + 1);
  expect(mayConnect('b')).toBe(true); // each server counts for itself
  vi.advanceTimersByTime(600_000);
  for (let i = 0; i < 8; i++) expect(mayConnect('a')).toBe(true);
  expect(mayConnect('a')).toBe(false);
});
