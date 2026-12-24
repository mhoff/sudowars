import type { Messages } from './i18n/en';

export type ErrorCode = keyof Messages['errors'];

/**
 * An error meant for the player. It carries a code instead of a sentence, since it may be shown on
 * another player's device in another language. `errorText` in src/i18n turns it into words.
 */
export class AppError extends Error {
  constructor(code: ErrorCode) { super(code); }
}

export const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
