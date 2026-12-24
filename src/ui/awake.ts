import { useEffect, useState } from 'preact/hooks';

/** Missing over plain HTTP and in older browsers. */
export const canStayAwake = 'wakeLock' in navigator;

/** Keeps the screen on while `on`. Returns true if the device refuses, for example to save battery. */
export function useWakeLock(on = true): boolean {
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (!on || !canStayAwake) return;
    let lock: WakeLockSentinel | undefined;
    let live = true;
    // The browser drops the lock whenever the page is hidden, so ask again on return.
    const get = async () => {
      if (document.hidden) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (!live) return void next.release();
        lock = next;
        setRefused(false);
      } catch { if (live && !document.hidden) setRefused(true); }
    };
    void get();
    document.addEventListener('visibilitychange', get);
    return () => { live = false; void lock?.release(); setRefused(false); document.removeEventListener('visibilitychange', get); };
  }, [on]);
  return refused;
}
