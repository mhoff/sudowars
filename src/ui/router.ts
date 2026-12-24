import { computed, signal } from '@preact/signals';

const hash = signal(location.hash);

/** Decides about leaving the current page by link, menu or the browser's back button. */
type Guard = (to: string) => boolean;
let guard: Guard | null = null;
export const setGuard = (g: Guard | null) => (guard = g);

const pathOf = (h: string) => h.replace(/^#\/?/, '');

addEventListener('hashchange', () => {
  if (location.hash === hash.value) return;
  if (guard && !guard(pathOf(location.hash))) {
    // The browser has already moved, so put the address back. This fires no event.
    history.pushState(null, '', hash.value);
    return;
  }
  hash.value = location.hash;
});

export const route = computed(() => {
  const [path, query = ''] = pathOf(hash.value).split('?');
  const [page = '', id = ''] = path.split('/');
  return { page, id, query: new URLSearchParams(query) };
});

/** Navigation by the app itself, which the guard does not question. */
export function go(path: string, replace = false): void {
  if (replace) location.replace('#/' + path);
  else location.hash = '#/' + path;
  hash.value = location.hash;
}
