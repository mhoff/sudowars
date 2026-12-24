import { signal } from '@preact/signals';

/** What the device itself says. False is certain; true only means that it is on some network. */
export const connected = signal(navigator.onLine);
addEventListener('online', () => { connected.value = true; });
addEventListener('offline', () => { connected.value = false; });

/** Asks the server this app came from, past the offline cache. Any answer at all will do. */
export async function isOnline(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    await fetch(`./?online=${Date.now()}`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) });
    return true;
  } catch { return false; }
}
