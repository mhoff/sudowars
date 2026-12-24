import { computed, effect, signal } from '@preact/signals';
import { settings, updateSettings } from '../game/settings';
import { isTheme, themeFromUrl, type Theme } from '../game/themes';

/**
 * A theme named in the address wins over the saved one without replacing it. It lasts until the
 * app is closed or the player decides, even when moving on changes the address.
 */
export const linkedTheme = signal<Theme | null>(themeFromUrl(new URL(location.href)));
addEventListener('hashchange', () => { linkedTheme.value = themeFromUrl(new URL(location.href)) ?? linkedTheme.value; });

export const theme = computed<Theme>(() => linkedTheme.value ?? (isTheme(settings.value.theme) ? settings.value.theme : 'auto'));

/** Goes back to the saved theme. The address must let go of it too, or a reload would bring it back. */
export function dropLinkedTheme(): void {
  linkedTheme.value = null;
  const url = new URL(location.href);
  if (!url.searchParams.has('theme')) return;
  url.searchParams.delete('theme');
  history.replaceState(history.state, '', url);
}

export function chooseTheme(next: Theme): void {
  updateSettings({ theme: next });
  dropLinkedTheme();
}

const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((el) => ({ el, own: el.content }));
effect(() => {
  const root = document.documentElement;
  if (theme.value === 'auto') delete root.dataset.theme;
  else root.dataset.theme = theme.value;
  // The browser's own bars follow along.
  const bg = theme.value !== 'auto' && getComputedStyle(root).getPropertyValue('--bg').trim();
  bars.forEach(({ el, own }) => { el.content = bg || own; });
});
