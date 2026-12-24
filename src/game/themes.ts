/** Named after background and highlight, except for the two that 'auto' picks from. It follows the device. The colours are in src/ui/styles.css. */
export const THEMES = ['auto', 'light', 'dark', 'black-blue', 'black-pink'] as const;
export type Theme = (typeof THEMES)[number];

export const isTheme = (s: unknown): s is Theme => THEMES.includes(s as Theme);

/** `?theme=black-pink` before or after the #. Null if there is none, or none that exists. */
export function themeFromUrl(url: URL): Theme | null {
  const inHash = url.hash.includes('?') ? url.hash.slice(url.hash.indexOf('?')) : '';
  const theme = url.searchParams.get('theme') ?? new URLSearchParams(inHash).get('theme');
  return isTheme(theme) ? theme : null;
}
