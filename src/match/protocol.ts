import type { LayoutSpec } from '../engine/layout';
import type { Outdated } from '../game/board';
import type { Difficulty, ShapeId, SymbolChoice } from '../engine/variants';

export const PROTOCOL = 2;
export const MAX_PLAYERS = 8;

export type Mode = 'coop' | 'race' | 'claim';

/** In the order they are offered. Names and descriptions are in src/i18n. */
export const MODES: Mode[] = ['coop', 'race', 'claim'];

/** The symbols are the same for everyone in the room. */
export interface MatchConfig extends SymbolChoice {
  mode: Mode;
  shape: ShapeId;
  n: number;
  difficulty: Difficulty;
  /** Conquest: points lost for a wrong digit. */
  penalty: number;
  /** Conquest: seconds a player is locked out after a wrong digit. */
  lockout: number;
  /** Together: mark wrong digits right away. */
  showMistakes: boolean;
  outdated: Outdated;
  /** Whether players may fill in or clear all notes at once. */
  fillNotes: boolean;
}

/** For rooms and choices saved before these options existed. */
export const HELPERS: Pick<MatchConfig, 'outdated' | 'fillNotes'> = { outdated: 'remove', fillNotes: true };

export interface Player {
  /** 1-based; identifies the player and their colour. */
  slot: number;
  /** Empty if the player did not give one. Each device then shows its own word for it. */
  name: string;
  online: boolean;
  /** Went for good, rather than losing the connection. */
  left?: boolean;
  score: number;
  misses: number;
  /** Race: cells filled so far. */
  filled: number;
}

export type Phase = 'lobby' | 'generating' | 'countdown' | 'playing' | 'paused' | 'done';

export interface MatchPuzzle {
  spec: LayoutSpec;
  givens: number[];
  /** Withheld from competitors until the match ends. */
  solution?: number[];
}

export interface MatchState {
  phase: Phase;
  config: MatchConfig;
  players: Player[];
  matchId: string;
  puzzle: MatchPuzzle | null;
  values: number[];
  notes: number[];
  /** Slot of the player who filled each cell, 0 for nobody. */
  owners: number[];
  /** Milliseconds played; the countdown leads up to it. */
  clock: number;
  /** Milliseconds until play begins or resumes. */
  startsIn: number;
  /** Slot of the player who last paused or resumed, 0 before that. */
  pausedBy: number;
  result: { winners: number[]; solved: boolean } | null;
}

export type ToHost =
  | { t: 'hello'; proto: number; key: string; name: string }
  | { t: 'set'; cell: number; value: number }
  | { t: 'note'; cell: number; mask: number }
  | { t: 'cursor'; cell: number }
  | { t: 'progress'; filled: number }
  | { t: 'submit'; values: number[] }
  | { t: 'pause' }
  | { t: 'resume' }
  | { t: 'ping' }
  | { t: 'bye' };

export type ToClient =
  | { t: 'welcome'; slot: number }
  /** `reason` is an ErrorCode, put into words by the guest's device. */
  | { t: 'refused'; reason: string }
  | { t: 'sync'; state: MatchState }
  | { t: 'players'; players: Player[] }
  | { t: 'set'; cell: number; value: number; by: number }
  | { t: 'note'; cell: number; mask: number; by: number }
  | { t: 'cursor'; cell: number; by: number }
  | { t: 'claim'; cell: number; value: number; by: number }
  | { t: 'miss'; cell: number; value: number; by: number; lock: number }
  /** The host ignored a claim, for example because the player is locked out. */
  | { t: 'drop'; cell: number }
  | { t: 'rejected' }
  /** The host closed the room for good, so there is no point in reconnecting. */
  | { t: 'closed' }
  | { t: 'pong' };

export const PING_EVERY = 4000;
export const SILENCE_LIMIT = 20_000;
export const COUNTDOWN = 3000;
