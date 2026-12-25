import { batch, computed, signal } from '@preact/signals';
import { buildLayout, isValidSpec, type Layout } from '../engine/layout';
import { bit } from '../engine/solver';
import * as B from '../game/board';
import { load, save } from '../game/storage';
import { messageOf, type ErrorCode } from '../errors';
import type { JoinOptions, Link } from '../net/link';
import { PING_EVERY, PROTOCOL, SILENCE_LIMIT, type MatchState, type ToClient, type ToHost } from './protocol';

/** What stands between a player and the room: their own connection, the broker, or the host. */
export type Trouble = 'offline' | 'broker' | 'host';
const BROKER_ERRORS: string[] = ['brokerLost', 'brokerUnreachable', 'brokerSilent', 'brokerBusy'] satisfies ErrorCode[];
/** Most hosts answer right away, so blame them only after a moment. */
const HOST_GRACE = 2000;

export type ConnStatus = 'connecting' | 'open' | 'retrying' | 'lost' | 'refused' | 'closed';

const EMPTY = B.newBoard([]);
const RETRY_DELAYS = [300, 1000, 2000, 4000, 8000];
/** A server that refuses connections is overloaded or has had enough of us, so leave it alone for longer each time. */
const BROKER_DELAYS = [2000, 5000, 15_000, 30_000, 60_000];
/** Long enough without a word from the broker to say so. */
const BROKER_GRACE = 5000;
/** How long the host gets to answer when this device wakes up. */
const PROBE_TIME = 4000;

/** A player's side of a match. The hosting player uses one too, over a loopback link. */
export class MatchClient {
  readonly status = signal<ConnStatus>('connecting');
  /** An error code or a library's message. */
  readonly error = signal('');
  /** Why reconnecting takes a while. Empty until that is known. */
  readonly trouble = signal<Trouble | ''>('');
  /** Local time of the next attempt while waiting for it, otherwise 0. */
  readonly nextTry = signal(0);
  readonly slot = signal(0);
  readonly state = signal<MatchState | null>(null);
  readonly layout = signal<Layout | null>(null);
  readonly board = signal<B.BoardState>(EMPTY);
  readonly owners = signal<number[]>([]);
  /** Where teammates are looking: slot to cell. */
  readonly cursors = signal<Record<number, number>>({});
  /** Conquest claims waiting for the host's verdict: cell to digit. */
  readonly pending = signal<Record<number, number>>({});
  readonly lockedUntil = signal(0);
  /** The latest event worth animating. */
  readonly flash = signal<{ kind: 'claim' | 'miss'; cell: number; value: number; by: number; id: number } | null>(null);
  /** Race: the full board that was handed in has a mistake. */
  readonly rejected = signal(false);
  /** Local time at which play begins or resumes. */
  readonly goAt = signal(0);
  /** Local time at which the clock read zero. */
  readonly startedAt = signal(0);
  /** Together: this player's own moves, so undo never touches a teammate's. */
  private mine = signal<{ cell: number; value: number; note: number; after: number }[][]>([]);
  readonly canUndo = computed(() => (this.state.value?.config.mode === 'coop' ? this.mine.value : this.board.value.undo).length > 0);
  readonly canRedo = computed(() => this.state.value?.config.mode !== 'coop' && this.board.value.redo.length > 0);

  private link: Link | null = null;
  private heard = 0;
  /** Connections tried since the host last let us in; sets the pace of retries. */
  private tries = 0;
  private lockLeft = 0;
  private unanswered = false;
  private lastTick = Date.now();
  private disposed = false;
  private flashId = 0;
  private pinger: ReturnType<typeof setInterval>;
  private attempt: { abort: AbortController; since: number; persistent: boolean } | null = null;
  private skipWait: (() => void) | null = null;

  constructor(
    private readonly connect: (signal: AbortSignal, opts: JoinOptions) => Promise<Link>,
    /** `returning` keeps trying from the start, for a player who was in the room before. */
    private readonly opts: { key: string; name: string; canReconnect: boolean; returning?: boolean; isOnline?: () => Promise<boolean> },
  ) {
    this.pinger = setInterval(() => {
      const now = Date.now();
      const slept = now - this.lastTick > PING_EVERY * 2;
      this.lastTick = now;
      if (!this.link) return;
      if (slept) this.probe();
      else if (now - this.heard > SILENCE_LIMIT) this.link.close();
      else this.send({ t: 'ping' });
    }, PING_EVERY);
    if (opts.returning) this.status.value = 'retrying';
    void this.open(!!opts.returning);
  }

  /** A first visit gives up on failure, since the code may be wrong. A known room is retried until the player leaves. */
  private async open(persistent: boolean): Promise<void> {
    this.attempt?.abort.abort();
    this.skipWait?.();
    const mine = (this.attempt = { abort: new AbortController(), since: Date.now(), persistent });
    const stale = () => this.disposed || this.attempt !== mine;
    let refusals = 0;
    while (!stale()) {
      if (persistent && this.tries > 0) {
        const [delays, n] = refusals ? [BROKER_DELAYS, refusals] : [RETRY_DELAYS, this.tries];
        const delay = delays[Math.min(n, delays.length) - 1];
        this.nextTry.value = Date.now() + delay;
        await new Promise<void>((done) => {
          const t = setTimeout(done, delay);
          this.skipWait = () => { clearTimeout(t); done(); };
        });
        if (stale()) return;
        this.skipWait = null;
        this.nextTry.value = 0;
      }
      this.tries++;
      let over = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        mine.since = Date.now();
        const reached = () => {
          clearTimeout(timer);
          if (over || stale()) return;
          refusals = 0;
          if (this.trouble.value !== 'host') this.trouble.value = '';
          timer = setTimeout(() => { if (!over && !stale()) this.trouble.value = 'host'; }, HOST_GRACE);
        };
        timer = setTimeout(() => void this.isOnline().then((online) => {
          if (!over && !stale() && !this.trouble.value) this.trouble.value = online ? 'broker' : 'offline';
        }), BROKER_GRACE);
        const link = await this.connect(mine.abort.signal, { returning: persistent, reached }).finally(() => { over = true; clearTimeout(timer); });
        if (stale()) return link.close();
        this.attempt = null;
        this.link = link;
        this.heard = Date.now();
        link.onMessage((m) => this.receive(m as ToClient));
        link.onClose(() => this.dropped(link));
        this.send({ t: 'hello', proto: PROTOCOL, key: this.opts.key, name: this.opts.name });
        return;
      } catch (e) {
        if (stale()) return;
        const error = messageOf(e) || ('connectionFailed' satisfies ErrorCode);
        if (BROKER_ERRORS.includes(error)) {
          const online = await this.isOnline();
          if (stale()) return;
          this.trouble.value = online ? 'broker' : 'offline';
          refusals++;
        }
        this.error.value = this.trouble.value === 'offline' ? ('offline' satisfies ErrorCode) : error;
        if (!persistent) {
          this.attempt = null;
          this.status.value = 'lost';
          return;
        }
      }
    }
  }

  private dropped(link: Link): void {
    if (this.link !== link) return;
    this.link = null;
    if (this.disposed || this.status.value === 'refused' || this.status.value === 'closed') return;
    this.pending.value = {};
    if (this.opts.canReconnect) {
      this.status.value = 'retrying';
      // Losing one's own network is the most common reason and quick to find out.
      void this.isOnline().then((online) => { if (!online && this.status.value === 'retrying' && !this.trouble.value) this.trouble.value = 'offline'; });
      void this.open(true);
    } else {
      this.error.value = 'connectionLost' satisfies ErrorCode;
      this.status.value = 'lost';
    }
  }

  private isOnline(): Promise<boolean> { return this.opts.isOnline?.() ?? Promise.resolve(true); }

  /** Call when the app returns to the foreground or the network comes back. */
  wake(): void {
    if (this.disposed) return;
    if (this.link) this.probe();
    else if (this.skipWait) this.skipWait();
    // An attempt that was frozen halfway rarely recovers, so start over.
    else if (this.attempt && Date.now() - this.attempt.since > 5000) void this.open(this.attempt.persistent);
  }

  /** Dead connections can look alive for a long time after sleep, so ask the host. */
  private probe(): void {
    const link = this.link;
    if (!link) return;
    this.unanswered = true;
    this.send({ t: 'ping' });
    setTimeout(() => { if (this.link === link && this.unanswered) link.close(); }, PROBE_TIME);
  }

  /** Does not wait for the next attempt to be due. */
  tryNow(): void { this.skipWait?.(); }

  retry(): void {
    if (this.status.value !== 'lost' || !this.opts.canReconnect) return;
    this.status.value = 'connecting';
    this.trouble.value = '';
    void this.open(false);
  }

  /** `moved` says no goodbye, because the player carries on in another window. */
  dispose(moved = false): void {
    this.disposed = true;
    this.attempt?.abort.abort();
    this.skipWait?.();
    clearInterval(this.pinger);
    if (!moved) this.send({ t: 'bye' });
    const link = this.link;
    // Give the goodbye a moment to leave the send buffer.
    setTimeout(() => link?.close(), 100);
  }

  private send(m: ToHost): void { this.link?.send(m); }

  // ---- Incoming -----------------------------------------------------------

  private receive(m: ToClient): void {
    // A welcome that crosses with the goodbye must not bring the room back.
    if (this.disposed) return;
    this.heard = Date.now();
    this.unanswered = false;
    if (!m || typeof m !== 'object') return;
    batch(() => this.apply(m));
  }

  private inBoard = (cell: number) => Number.isInteger(cell) && cell >= 0 && cell < this.board.value.values.length;

  private apply(m: ToClient): void {
    const st = this.state.value;
    switch (m.t) {
      case 'welcome':
        this.slot.value = m.slot;
        this.status.value = 'open';
        this.tries = 0;
        this.nextTry.value = 0;
        this.trouble.value = '';
        this.error.value = '';
        break;
      case 'refused':
        this.status.value = 'refused';
        this.error.value = m.reason;
        this.link?.close();
        break;
      case 'closed':
        this.status.value = 'closed';
        this.link?.close();
        break;
      case 'sync': this.sync(m.state); break;
      case 'players': if (st) this.state.value = { ...st, players: m.players }; break;
      case 'cursor': this.cursors.value = { ...this.cursors.value, [m.by]: m.cell }; break;
      case 'note':
        if (this.inBoard(m.cell)) this.patch([[m.cell, 0, m.mask]]);
        break;
      case 'set': {
        if (!this.inBoard(m.cell)) break;
        this.patch(B.valueChanges(this.layout.value!, this.board.value, m.cell, m.value, this.tidy));
        this.own(m.cell, m.value ? m.by : 0);
        break;
      }
      case 'claim': {
        if (!this.inBoard(m.cell)) break;
        this.settle(m.cell);
        this.patch(B.valueChanges(this.layout.value!, this.board.value, m.cell, m.value, this.tidy));
        this.own(m.cell, m.by);
        this.forget(m.cell);
        this.flash.value = { kind: 'claim', cell: m.cell, value: m.value, by: m.by, id: ++this.flashId };
        break;
      }
      case 'miss':
        if (m.by === this.slot.value) {
          this.settle(m.cell);
          this.lockedUntil.value = Date.now() + m.lock;
        }
        this.flash.value = { kind: 'miss', cell: m.cell, value: m.value, by: m.by, id: ++this.flashId };
        break;
      case 'drop': this.settle(m.cell); break;
      case 'rejected': this.rejected.value = true; break;
    }
  }

  private sync(s: MatchState): void {
    if (s.puzzle && (!isValidSpec(s.puzzle.spec) || !Array.isArray(s.puzzle.givens))) return;
    const old = this.state.value;
    const isNew = !old?.puzzle || old.matchId !== s.matchId;
    if (s.puzzle) {
      const L = isNew ? buildLayout(s.puzzle.spec) : this.layout.value!;
      if ([s.puzzle.givens, s.values, s.notes, s.owners].some((a) => a.length !== L.size)) return;
      if (isNew) this.layout.value = L;
      // Race boards and Conquest notes exist only on the player's device, so a reload restores them from here.
      const keep = isNew ? this.loadOwn(s, L) ?? B.newBoard(s.puzzle.givens) : this.board.value;
      if (s.config.mode === 'race') this.board.value = keep;
      else {
        this.board.value = { ...keep, values: s.values, notes: s.config.mode === 'coop' ? s.notes : keep.notes.map((m, i) => (s.values[i] ? 0 : m)) };
      }
      this.owners.value = s.owners;
      if (s.config.mode === 'claim') s.owners.forEach((o, cell) => o && this.forget(cell));
    } else {
      this.layout.value = null;
      this.board.value = EMPTY;
    }
    if (isNew || !s.puzzle) {
      this.mine.value = [];
      this.cursors.value = {};
      this.lockedUntil.value = 0;
      this.lockLeft = 0;
      this.rejected.value = false;
      this.flash.value = null;
    }
    this.pending.value = {};
    const now = Date.now();
    // Conquest lockouts stand still during a pause, as they do on the host.
    if (old?.phase === 'playing' && s.phase === 'paused') this.lockLeft = Math.max(0, this.lockedUntil.value - now);
    this.goAt.value = now + (s.startsIn ?? 0);
    if (s.phase === 'countdown') {
      this.lockedUntil.value = this.lockLeft ? this.goAt.value + this.lockLeft : 0;
    }
    if (s.phase !== 'playing') this.flash.value = null;
    else this.lockLeft = 0;
    this.startedAt.value = now - s.clock;
    this.state.value = s;
    if (s.phase === 'playing' && s.config.mode === 'race' && this.board.value.values.length) this.reportRace();
  }

  private patch(changes: [number, number, number][]): void {
    const b = this.board.value;
    const values = b.values.slice();
    const notes = b.notes.slice();
    for (const [c, v, n] of changes) (values[c] = v), (notes[c] = n);
    this.board.value = { ...b, values, notes };
  }
  private own(cell: number, slot: number): void {
    this.owners.value = this.owners.value.with(cell, slot);
  }
  private settle(cell: number): void {
    const { [cell]: _, ...rest } = this.pending.value;
    this.pending.value = rest;
  }
  /** Drops a claimed cell from the note history so undo cannot empty it. */
  private forget(cell: number): void {
    const strip = (h: B.BoardState['undo']) => h.map((step) => step.filter(([c]) => c !== cell)).filter((s) => s.length);
    const b = this.board.value;
    this.board.value = { ...b, undo: strip(b.undo), redo: strip(b.redo) };
  }

  pause(): void { this.send({ t: 'pause' }); }
  resume(): void { this.send({ t: 'resume' }); }

  // ---- The player's own moves ----------------------------------------------

  private get mode() { return this.state.value?.config.mode; }
  private get live() { return this.state.value?.phase === 'playing' && this.status.value === 'open'; }

  /** The room decides, so that everybody gets the same help. */
  private get tidy() { return this.state.value?.config.outdated === 'remove'; }

  setValue(cell: number, value: number): void {
    const b = this.board.value;
    if (!this.live || b.givens[cell]) return;
    if (this.mode === 'race') return this.race(B.setValue(this.layout.value!, b, cell, value, this.tidy));
    if (this.mode === 'claim') {
      if (!value) return this.setNote(cell, 0);
      if (b.values[cell] || this.pending.value[cell] || Date.now() < this.lockedUntil.value) return;
      this.pending.value = { ...this.pending.value, [cell]: value };
      return this.send({ t: 'set', cell, value });
    }
    if (b.values[cell] === value && !b.notes[cell]) return;
    this.mine.value = [...this.mine.value, [{ cell, value: b.values[cell], note: b.notes[cell], after: value }]];
    batch(() => this.apply({ t: 'set', cell, value, by: this.slot.value }));
    this.send({ t: 'set', cell, value });
  }

  toggleNote(cell: number, value: number): void {
    this.setNote(cell, this.board.value.notes[cell] ^ bit(value));
  }

  private setNote(cell: number, mask: number): void {
    const b = this.board.value;
    if (!this.live || b.values[cell]) return;
    if (this.mode === 'race') return this.race(B.setNote(b, cell, mask));
    if (this.mode === 'claim') return this.keepNotes(B.setNote(b, cell, mask));
    this.mine.value = [...this.mine.value, [{ cell, value: 0, note: b.notes[cell], after: 0 }]];
    this.shareNote(cell, mask);
  }

  private shareNote(cell: number, mask: number): void {
    this.patch([[cell, 0, mask]]);
    this.send({ t: 'note', cell, mask });
  }

  fillNotes(): void { this.rewriteNotes((b) => B.fillNotes(this.layout.value!, b)); }

  /** In Together this clears the shared notes, so for everyone. */
  clearNotes(): void { this.rewriteNotes(B.clearNotes); }

  private rewriteNotes(change: (b: B.BoardState) => B.BoardState): void {
    if (!this.live || !this.state.value!.config.fillNotes) return;
    const { notes } = this.board.value;
    const next = change(this.board.value);
    if (this.mode === 'race') return this.race(next);
    if (this.mode === 'claim') return this.keepNotes(next);
    const step = notes.flatMap((note, cell) => (note === next.notes[cell] ? [] : [{ cell, value: 0, note, after: 0 }]));
    if (!step.length) return;
    this.mine.value = [...this.mine.value, step];
    batch(() => step.forEach(({ cell }) => this.shareNote(cell, next.notes[cell])));
  }

  undo(): void {
    if (!this.live) return;
    if (this.mode === 'race') return this.race(B.undo(this.board.value));
    if (this.mode === 'claim') return this.keepNotes(B.undo(this.board.value));
    const last = this.mine.value.at(-1);
    if (!last) return;
    this.mine.value = this.mine.value.slice(0, -1);
    batch(() => last.forEach(({ cell, value, note, after }) => {
      const now = this.board.value.values[cell];
      // A teammate has changed this cell since; their digit stays.
      if (now !== after) return;
      if (now !== value) {
        this.apply({ t: 'set', cell, value, by: this.slot.value });
        this.send({ t: 'set', cell, value });
      }
      if (!value) this.shareNote(cell, note);
    }));
  }

  redo(): void {
    if (!this.live) return;
    if (this.mode === 'race') this.race(B.redo(this.board.value));
    else if (this.mode === 'claim') this.keepNotes(B.redo(this.board.value));
  }

  setCursor(cell: number): void {
    if (this.live && this.mode === 'coop') this.send({ t: 'cursor', cell });
  }

  private race(next: B.BoardState): void {
    if (next === this.board.value) return;
    this.board.value = next;
    this.rejected.value = false;
    this.saveOwn();
    this.reportRace();
  }

  private keepNotes(next: B.BoardState): void {
    this.board.value = next;
    this.saveOwn();
  }

  /** One slot per player: only the current match matters. */
  private saveOwn(): void {
    save('own.' + this.opts.key, { matchId: this.state.value!.matchId, board: this.board.value });
  }

  private loadOwn(s: MatchState, L: Layout): B.BoardState | null {
    const own = load<{ matchId: string; board: B.BoardState } | null>('own.' + this.opts.key, null);
    return own?.matchId === s.matchId && own.board?.values?.length === L.size && own.board.notes?.length === L.size ? own.board : null;
  }

  private reportRace(): void {
    const { values } = this.board.value;
    this.send({ t: 'progress', filled: values.filter(Boolean).length });
    if (B.isFull(values)) this.send({ t: 'submit', values });
  }
}
