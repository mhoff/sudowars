import { signal } from '@preact/signals';
import { t } from '../i18n';
import { Icon } from './common';

/** Chromium only, so the DOM typings leave it out. */
interface InstallEvent extends Event { prompt(): Promise<unknown> }

const offer = signal<InstallEvent | null>(null);

// Fires early and only once, so this listens from the start rather than when the button appears.
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // the button takes the place of the browser's own banner
  offer.value = e as InstallEvent;
});
addEventListener('appinstalled', () => { offer.value = null; });

/** Shows only where the browser can install the app and has not done so yet. */
export function InstallButton() {
  const e = offer.value;
  if (!e) return null;
  // An offer can be used once. The browser makes a new one if the player declines.
  const install = () => { offer.value = null; void e.prompt().catch(() => {}); };
  return <button type="button" class="btn quiet install" onClick={install}><Icon name="install" />{t().common.install}</button>;
}
