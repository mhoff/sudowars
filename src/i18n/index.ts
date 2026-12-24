import { computed, effect, signal } from '@preact/signals';
import { settings } from '../game/settings';
import { de } from './de';
import { en, type Messages } from './en';

/** Each language is listed under its own name, so it can be found from any other. */
export const LANGUAGES = {
  en: { name: 'English', messages: en },
  de: { name: 'Deutsch', messages: de },
} satisfies Record<string, { name: string; messages: Messages }>;

export type Language = keyof typeof LANGUAGES;

const isLanguage = (s: string): s is Language => Object.hasOwn(LANGUAGES, s);

/** The first supported language in the user's order of preference, regardless of region: de-AT is German. */
export function pickLanguage(preferred: readonly string[]): Language {
  return preferred.map((tag) => tag.toLowerCase().split('-')[0]).find(isLanguage) ?? 'en';
}

const preferred = signal<readonly string[]>(navigator.languages);
globalThis.addEventListener?.('languagechange', () => { preferred.value = navigator.languages; });

/** What "Automatic" resolves to on this device. */
export const deviceLanguage = computed(() => pickLanguage(preferred.value));

export const language = computed<Language>(() => {
  const chosen = settings.value.language;
  return isLanguage(chosen) ? chosen : deviceLanguage.value;
});

/** The texts in the current language. Components that call this re-render when it changes. */
export const t = (): Messages => LANGUAGES[language.value].messages;

/** Words for an error code. Anything else, such as a message from a library, is shown as it is. */
export const errorText = (message: string): string => {
  const { errors } = t();
  return Object.hasOwn(errors, message) ? errors[message as keyof typeof errors] : message;
};

export const percent = (ratio: number) => new Intl.NumberFormat(language.value, { style: 'percent' }).format(ratio);
export const list = (items: string[]) => new Intl.ListFormat(language.value).format(items);

// Screen readers, hyphenation and the browser's own translation offer rely on this.
effect(() => {
  document.documentElement.lang = language.value;
  document.querySelector('meta[name="description"]')?.setAttribute('content', t().description);
});
