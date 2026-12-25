import type { Puzzle, PuzzleRequest } from '../engine/generator';
import { buildLayout, type Layout } from '../engine/layout';
import { randomCode } from '../engine/rng';
import { isValidChoice } from '../engine/variants';
import { fullMask } from '../engine/solver';
import { isCorrect, valueChanges } from '../game/board';
import { AppError, type ErrorCode } from '../errors';
import type { Link } from '../net/link';
import {
  COUNTDOWN, HELPERS, MAX_PLAYERS, PROTOCOL, SILENCE_LIMIT,
  type MatchConfig, type MatchState, type Phase, type Player, type ToClient, type ToHost,
} from './protocol';

interface Seat { key: string; player: Player; link: Link | null; heard: number; lockedUntil: number }

/** Everything needed to carry on a match after the host's page was closed. */
export interface HostSave {
  config: MatchConfig;
  phase: Phase;
  puzzle: Puzzle | null;
  values: number[];
  notes: number[];
  owners: number[];
  startAt: number;
  endClock: number;
  held: number;
  pausedBy: number;
  result: MatchState['result'];
  matchId: string;
  seats: { key: string; player: Player }[];
  savedAt: number;
}

const SWEEP_EVERY = 5000;

const int = (x: unknown, lo: number, hi: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;

/**
 * The single source of truth for a match. It runs on the hosting device and
 * decides the order of moves, so two players can never both win a cell.
 */
export class MatchHost {
  private seats: Seat[] = [];
  private phase: Phase = 'lobby';
  private puzzle: Puzzle | null = null;
  private layout: Layout | null = null;
  private values: number[] = [];
  private notes: number[] = [];
  private owners: number[] = [];
  private startAt = 0;
  private result: MatchState['result'] = null;
  /** Time played when the match was last paused; the clock continues from here. */
  private held = 0;
  private pausedBy = 0;
  private pausedAt = 0;
  private matchId = '';
  private startTimer: ReturnType<typeof setTimeout> | undefined;
  private sweeper: ReturnType<typeof setInterval>;
  private job: AbortController | null = null;
  private disposed = false;
  private lastSweep = Date.now();
  /** Called after every change worth saving. */
  onChange: () => void = () => {};

  constructor(
    private config: MatchConfig,
    private readonly generate: (req: PuzzleRequest, signal: AbortSignal) => Promise<Puzzle>,
    saved?: HostSave,
  ) {
    if (saved) this.restore(saved);
    this.sweeper = setInterval(() => {
      const now = Date.now();
      // After this device slept, silence says nothing about the players: listen afresh.
      const slept = now - this.lastSweep > SWEEP_EVERY * 2;
      this.lastSweep = now;
      for (const s of this.seats) {
        if (slept) s.heard = now;
        else if (s.link && now - s.heard > SILENCE_LIMIT) s.link.close();
      }
    }, SWEEP_EVERY);
  }

  save(): HostSave {
    const { config, phase, puzzle, values, notes, owners, startAt, endClock, held, pausedBy, result, matchId } = this;
    return {
      config, phase, puzzle, values, notes, owners, startAt, endClock, held, pausedBy, result, matchId,
      seats: this.seats.map(({ key, player }) => ({ key, player })), savedAt: Date.now(),
    };
  }

  private restore(s: HostSave): void {
    this.config = { ...HELPERS, ...s.config };
    if (!s.puzzle || !['countdown', 'playing', 'paused', 'done'].includes(s.phase)) return;
    this.puzzle = s.puzzle;
    this.layout = buildLayout(s.puzzle.spec);
    Object.assign(this, { values: s.values, notes: s.notes, owners: s.owners, matchId: s.matchId, result: s.result, endClock: s.endClock, held: s.held ?? 0, pausedBy: s.pausedBy ?? 0, pausedAt: Date.now() });
    this.seats = s.seats.map(({ key, player }) => ({ key, player: { ...player, online: false }, link: null, heard: 0, lockedUntil: 0 }));
    if (s.phase === 'countdown') return this.countdown();
    this.phase = s.phase;
    // Nobody could play while the host was away, so that time does not count.
    this.startAt = s.startAt + (Date.now() - s.savedAt);
  }

  private countdown(): void {
    this.phase = 'countdown';
    this.startAt = Date.now() + COUNTDOWN - this.held;
    this.startTimer = setTimeout(() => { this.phase = 'playing'; this.broadcastSync(); }, COUNTDOWN);
  }

  addLink(link: Link): void {
    if (this.disposed) return link.close();
    link.onMessage((raw) => {
      if (!raw || typeof raw !== 'object') return;
      const msg = raw as ToHost;
      if (msg.t === 'hello') return this.hello(link, msg);
      const seat = this.seats.find((s) => s.link === link);
      if (!seat) return;
      seat.heard = Date.now();
      this.handle(seat, msg);
    });
    link.onClose(() => {
      const seat = this.seats.find((s) => s.link === link);
      if (seat) this.leave(seat);
    });
  }

  configure(config: MatchConfig): void {
    if (this.phase !== 'lobby' && this.phase !== 'done') return;
    this.config = config;
    this.broadcastSync();
  }

  async start(): Promise<void> {
    if (this.phase !== 'lobby' && this.phase !== 'done') return;
    const { shape, n, difficulty } = this.config;
    if (!isValidChoice(shape, n, difficulty)) throw new AppError('puzzleUnavailable');
    this.reset('generating');
    this.broadcastSync();
    const job = (this.job = new AbortController());
    let puzzle: Puzzle;
    try {
      puzzle = await this.generate({ shape, n, difficulty, seed: randomCode(12) }, job.signal);
    } catch (e) {
      if (job.signal.aborted) return;
      this.reset('lobby');
      this.broadcastSync();
      throw e;
    }
    if (job.signal.aborted) return;
    this.puzzle = puzzle;
    this.layout = buildLayout(puzzle.spec);
    this.values = puzzle.givens.slice();
    this.notes = puzzle.givens.map(() => 0);
    this.owners = puzzle.givens.map(() => 0);
    this.matchId = randomCode(10);
    this.countdown();
    this.broadcastSync();
  }

  private pause(by: number): void {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return;
    if (this.phase === 'playing') this.held = Date.now() - this.startAt;
    clearTimeout(this.startTimer);
    this.phase = 'paused';
    this.pausedBy = by;
    this.pausedAt = Date.now();
    this.broadcastSync();
  }

  private resume(by: number): void {
    if (this.phase !== 'paused') return;
    // Lockouts stand still during a pause, so it cannot be used to sit one out.
    const away = Date.now() + COUNTDOWN - this.pausedAt;
    for (const s of this.seats) if (s.lockedUntil > this.pausedAt) s.lockedUntil += away;
    this.pausedBy = by;
    this.countdown();
    this.broadcastSync();
  }

  /** Ends the current match, or cancels one that is still starting. */
  stop(): void {
    if (this.phase === 'playing' || this.phase === 'paused' || (this.phase === 'countdown' && this.held > 0)) return this.finish(false);
    if (this.phase === 'lobby') return;
    this.reset('lobby');
    this.broadcastSync();
  }

  /** `moved` keeps guests retrying, because the room lives on in another window. */
  dispose(moved = false): void {
    this.disposed = true;
    clearInterval(this.sweeper);
    clearTimeout(this.startTimer);
    this.job?.abort();
    this.onChange = () => {};
    if (!moved) this.broadcast({ t: 'closed' });
    const links = this.seats.map((s) => s.link);
    this.seats = [];
    // Give the goodbye a moment to leave the send buffers.
    setTimeout(() => links.forEach((l) => l?.close()), 150);
  }

  private reset(phase: Phase): void {
    clearTimeout(this.startTimer);
    this.job?.abort();
    this.phase = phase;
    this.puzzle = this.layout = this.result = null;
    this.held = this.pausedBy = 0;
    this.values = [];
    this.notes = [];
    this.owners = [];
    this.seats = this.seats.filter((s) => s.link);
    for (const s of this.seats) {
      Object.assign(s.player, { score: 0, misses: 0, filled: 0 });
      s.lockedUntil = 0;
    }
  }

  private hello(link: Link, msg: Extract<ToHost, { t: 'hello' }>): void {
    if (this.seats.some((s) => s.link === link)) return;
    const refuse = (reason: ErrorCode) => link.send({ t: 'refused', reason } satisfies ToClient);
    if (msg.proto !== PROTOCOL) return refuse('differentVersion');
    if (typeof msg.key !== 'string' || msg.key.length < 8 || msg.key.length > 64) return refuse('invalidRequest');
    const name = String(msg.name ?? '').trim().slice(0, 20);
    let seat = this.seats.find((s) => s.key === msg.key);
    if (seat) {
      // Same player on a new connection: hand over the seat before closing the old one.
      const old = seat.link;
      seat.link = link;
      old?.close();
      if (name) seat.player.name = name;
    } else {
      const used = new Set(this.seats.map((s) => s.player.slot));
      const slot = Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).find((i) => !used.has(i));
      if (!slot) return refuse('roomFull');
      seat = {
        key: msg.key, link, heard: 0, lockedUntil: 0,
        player: { slot, name, online: true, score: 0, misses: 0, filled: 0 },
      };
      this.seats.push(seat);
    }
    seat.heard = Date.now();
    seat.player.online = true;
    seat.player.left = false;
    link.send({ t: 'welcome', slot: seat.player.slot } satisfies ToClient);
    link.send({ t: 'sync', state: this.snapshot() } satisfies ToClient);
    this.broadcastPlayers();
  }

  private leave(seat: Seat): void {
    seat.link = null;
    seat.player.online = false;
    // Keep the seat during a match so the player can come back to their score.
    if (this.phase === 'lobby' || (this.phase === 'generating' && seat.player.left)) this.seats = this.seats.filter((s) => s !== seat);
    this.broadcastPlayers();
  }

  private handle(seat: Seat, msg: ToHost): void {
    if (msg.t === 'ping') return seat.link?.send({ t: 'pong' } satisfies ToClient);
    if (msg.t === 'bye') {
      seat.player.left = true;
      return seat.link?.close();
    }
    if (msg.t === 'pause') return this.pause(seat.player.slot);
    if (msg.t === 'resume') return this.resume(seat.player.slot);
    const { puzzle, layout } = this;
    if (this.phase !== 'playing' || !puzzle || !layout) return;
    const { mode } = this.config;
    const by = seat.player.slot;
    const cellOk = 'cell' in msg && int(msg.cell, 0, layout.size - 1);

    if (msg.t === 'cursor') {
      if (mode === 'coop' && (cellOk || msg.cell === -1)) this.broadcast({ t: 'cursor', cell: msg.cell, by }, seat);
    } else if (msg.t === 'set' && cellOk && int(msg.value, 0, layout.n) && !puzzle.givens[msg.cell]) {
      if (mode === 'coop') this.place(seat, msg.cell, msg.value);
      else if (mode === 'claim' && msg.value) this.claim(seat, msg.cell, msg.value);
    } else if (msg.t === 'note' && cellOk && mode === 'coop' && int(msg.mask, 0, fullMask(layout.n))) {
      if (this.values[msg.cell]) return;
      this.notes[msg.cell] = msg.mask;
      this.broadcast({ t: 'note', cell: msg.cell, mask: msg.mask, by });
    } else if (msg.t === 'progress' && mode === 'race' && int(msg.filled, 0, layout.size)) {
      seat.player.filled = msg.filled;
      this.broadcastPlayers();
    } else if (msg.t === 'submit' && mode === 'race' && Array.isArray(msg.values)) {
      if (msg.values.length === layout.size && isCorrect(msg.values, puzzle.solution)) {
        seat.player.filled = layout.size;
        this.finish(true, [by]);
      } else seat.link?.send({ t: 'rejected' } satisfies ToClient);
    }
  }

  private place(seat: Seat, cell: number, value: number): void {
    const { layout, puzzle } = this;
    const changes = valueChanges(layout!, { values: this.values, notes: this.notes }, cell, value, this.config.outdated === 'remove');
    for (const [c, v, n] of changes) (this.values[c] = v), (this.notes[c] = n);
    this.owners[cell] = value ? seat.player.slot : 0;
    this.broadcast({ t: 'set', cell, value, by: seat.player.slot });
    if (isCorrect(this.values, puzzle!.solution)) this.finish(true, this.seats.map((s) => s.player.slot));
  }

  private claim(seat: Seat, cell: number, value: number): void {
    const { player } = seat;
    const now = Date.now();
    if (this.values[cell] || now < seat.lockedUntil) return seat.link?.send({ t: 'drop', cell } satisfies ToClient);
    if (value !== this.puzzle!.solution[cell]) {
      player.misses++;
      player.score -= this.config.penalty;
      const lock = this.config.lockout * 1000;
      seat.lockedUntil = now + lock;
      this.broadcast({ t: 'miss', cell, value, by: player.slot, lock });
      return this.broadcastPlayers();
    }
    this.values[cell] = value;
    this.owners[cell] = player.slot;
    player.score++;
    this.broadcast({ t: 'claim', cell, value, by: player.slot });
    this.broadcastPlayers();
    if (this.values.every(Boolean)) this.finish(true);
  }

  private finish(solved: boolean, winners?: number[]): void {
    if (!winners) {
      const players = this.seats.map((s) => s.player);
      const top = Math.max(...players.map((p) => p.score));
      winners = this.config.mode === 'claim' && this.owners.some(Boolean) ? players.filter((p) => p.score === top).map((p) => p.slot) : [];
    }
    this.result = { winners, solved };
    clearTimeout(this.startTimer);
    this.endClock = this.phase === 'playing' ? Date.now() - this.startAt : this.held;
    this.phase = 'done';
    this.broadcastSync();
  }
  private endClock = 0;

  private snapshot(): MatchState {
    const { phase, puzzle, config } = this;
    const reveal = phase === 'done' || config.mode === 'coop';
    return {
      phase, config, matchId: this.matchId, result: this.result,
      players: this.players(),
      puzzle: puzzle && { spec: puzzle.spec, givens: puzzle.givens, ...(reveal ? { solution: puzzle.solution } : {}) },
      values: this.values, notes: this.notes, owners: this.owners,
      clock: phase === 'done' ? this.endClock : phase === 'playing' ? Date.now() - this.startAt : this.held,
      startsIn: phase === 'countdown' ? Math.max(0, this.startAt + this.held - Date.now()) : 0,
      pausedBy: this.pausedBy,
    };
  }

  private players = () => this.seats.map((s) => s.player);
  private broadcastPlayers = () => this.broadcast({ t: 'players', players: this.players() });
  private broadcastSync = () => this.broadcast({ t: 'sync', state: this.snapshot() });

  private broadcast(msg: ToClient, except?: Seat): void {
    for (const s of [...this.seats]) if (s !== except) s.link?.send(msg);
    if (msg.t !== 'cursor') this.onChange();
  }
}
