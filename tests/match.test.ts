import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
vi.stubGlobal('localStorage', mem());
vi.stubGlobal('sessionStorage', mem());

import { generatePuzzle, type Puzzle } from '../src/engine/generator';
import { bit } from '../src/engine/solver';
import { OUTDATED, outdatedNotes } from '../src/game/board';
import { MatchClient } from '../src/match/client';
import { MatchHost } from '../src/match/host';
import { HELPERS, type MatchConfig, type Mode } from '../src/match/protocol';
import { loopback, type Link } from '../src/net/link';

const base: MatchConfig = { mode: 'coop', shape: 'classic', n: 4, difficulty: 'easy', penalty: 1, lockout: 3, showMistakes: true, ...HELPERS };
let host: MatchHost;
let puzzle: Puzzle;
let cleanup: (() => void)[] = [];

const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

function player(name: string) {
  const links: Link[] = [];
  const c = new MatchClient(async () => {
    const [a, b] = loopback();
    host.addLink(a);
    links.push(b);
    return b;
  }, { key: name.padEnd(10, '-'), name, canReconnect: true });
  cleanup.push(() => c.dispose());
  return Object.assign(c, { links });
}

async function begin(mode: Mode, extra: Partial<MatchConfig> = {}) {
  host = new MatchHost({ ...base, mode, ...extra }, async (req) => (puzzle = generatePuzzle(req)));
  cleanup.push(() => host.dispose());
  const a = player('Ada');
  const b = player('Bo');
  await tick();
  await host.start();
  await tick(3000);
  expect(a.state.value?.phase).toBe('playing');
  const empty = puzzle.givens.flatMap((g, i) => (g ? [] : [i]));
  return { a, b, empty, right: (c: number) => puzzle.solution[c], wrong: (c: number) => (puzzle.solution[c] % 4) + 1 };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => { cleanup.forEach((f) => f()); cleanup = []; vi.useRealTimers(); });

describe('conquest', () => {
  it('gives a contested cell to exactly one player and reveals it to the other', async () => {
    const { a, b, empty, right } = await begin('claim');
    expect(b.state.value!.puzzle!.solution).toBeUndefined();
    a.setValue(empty[0], right(empty[0]));
    b.setValue(empty[0], right(empty[0]));
    await tick();
    expect(a.state.value!.players.map((p) => p.score)).toEqual([1, 0]);
    expect(b.board.value.values[empty[0]]).toBe(right(empty[0]));
    expect(b.owners.value[empty[0]]).toBe(1);
    expect(b.pending.value).toEqual({});
  });

  it('penalises a wrong digit, locks the player out and keeps the cell open', async () => {
    const { a, b, empty, right, wrong } = await begin('claim');
    const c = empty[0];
    a.setValue(c, wrong(c));
    await tick();
    expect(a.state.value!.players[0]).toMatchObject({ score: -1, misses: 1 });
    a.setValue(c, right(c));
    await tick();
    expect(a.board.value.values[c]).toBe(0);
    await tick(3000);
    b.setValue(c, right(c));
    await tick();
    expect(b.state.value!.players[1].score).toBe(1);
  });

  it('ends with the highest score when every cell is taken', async () => {
    const { a, b, empty, right } = await begin('claim');
    empty.forEach((c, i) => (i < 2 ? b : a).setValue(c, right(c)));
    await tick();
    expect(a.state.value!.phase).toBe('done');
    expect(b.state.value!.result).toEqual({ winners: [1], solved: true });
    expect(b.state.value!.puzzle!.solution).toEqual(puzzle.solution);
  });
});

describe('race', () => {
  it('keeps boards private, rejects a wrong full board and crowns the first solver', async () => {
    const { a, b, empty, right, wrong } = await begin('race');
    empty.forEach((c, i) => a.setValue(c, i ? right(c) : wrong(c)));
    await tick();
    expect(a.rejected.value).toBe(true);
    expect(b.board.value.values).toEqual(puzzle.givens);
    expect(b.state.value!.players[0].filled).toBe(16);
    empty.forEach((c) => b.setValue(c, right(c)));
    await tick();
    expect(a.state.value!.result).toEqual({ winners: [2], solved: true });
  });
});

describe('together', () => {
  it('shares digits and notes, and undo only reverts your own move', async () => {
    const { a, b, empty, right } = await begin('coop');
    const [x, y] = empty;
    a.toggleNote(x, right(x));
    await tick();
    expect(b.board.value.notes[x]).toBe(1 << (right(x) - 1));
    a.setValue(x, right(x));
    b.setValue(y, right(y));
    await tick();
    a.undo();
    await tick();
    for (const p of [a, b]) {
      expect(p.board.value.values[x]).toBe(0);
      expect(p.board.value.notes[x]).toBe(1 << (right(x) - 1));
      expect(p.board.value.values[y]).toBe(right(y));
    }
    empty.forEach((c) => a.setValue(c, right(c)));
    await tick();
    expect(b.state.value!.result).toEqual({ winners: [1, 2], solved: true });
  });
});

describe('together, filling notes', () => {
  it('undoes in one step and leaves digits placed since alone', async () => {
    const { a, b, empty, right } = await begin('coop');
    a.fillNotes();
    await tick();
    expect(b.board.value.notes[empty[0]]).toBeGreaterThan(0);
    b.setValue(empty[0], right(empty[0]));
    await tick();
    a.undo();
    await tick();
    expect(a.canUndo.value).toBe(false);
    for (const p of [a, b]) {
      expect(p.board.value.notes.every((n) => n === 0)).toBe(true);
      expect(p.board.value.values[empty[0]]).toBe(right(empty[0]));
    }
  });
});

it('clears shared notes for the whole team and restores them on undo', async () => {
  const { a, b } = await begin('coop');
  b.fillNotes();
  await tick();
  const before = b.board.value.notes;
  a.clearNotes();
  await tick();
  expect(b.board.value.notes.some(Boolean)).toBe(false);
  a.undo();
  await tick();
  expect(b.board.value.notes).toEqual(before);
});

it('gives everyone in the room the symbols the host picked', async () => {
  host = new MatchHost(base, async (req) => generatePuzzle(req));
  cleanup.push(() => host.dispose());
  const [a, b] = [player('Ada'), player('Bo')];
  await tick();
  host.configure({ ...base, symbols: 'dota' });
  await host.start();
  await tick(3000);
  const late = player('Cy');
  await tick();
  for (const p of [a, b, late]) expect(p.state.value!.config.symbols).toBe('dota');
});

describe('pausing', () => {
  it('stops the clock and all moves for everyone, and resumes with a countdown', async () => {
    const { a, b, empty, right } = await begin('claim');
    await tick(5000);
    b.pause();
    await tick();
    for (const p of [a, b]) expect(p.state.value).toMatchObject({ phase: 'paused', pausedBy: 2, clock: 5000 });
    a.setValue(empty[0], right(empty[0]));
    await tick(60_000);
    expect(a.board.value.values[empty[0]]).toBe(0);
    a.resume();
    await tick();
    expect(b.state.value).toMatchObject({ phase: 'countdown', pausedBy: 1, clock: 5000, startsIn: 3000 });
    await tick(3000);
    expect(b.state.value).toMatchObject({ phase: 'playing', clock: 5000 });
    b.setValue(empty[0], right(empty[0]));
    await tick();
    expect(a.owners.value[empty[0]]).toBe(2);
  });

  it('does not let anyone sit out a lockout', async () => {
    const { a, empty, right, wrong } = await begin('claim');
    a.setValue(empty[0], wrong(empty[0]));
    await tick(1000);
    a.pause();
    await tick(30_000);
    a.resume();
    await tick(4000);
    a.setValue(empty[0], right(empty[0]));
    await tick();
    expect(a.pending.value).toEqual({});
    expect(a.board.value.values[empty[0]]).toBe(0);
    await tick(1000);
    a.setValue(empty[0], right(empty[0]));
    await tick();
    expect(a.board.value.values[empty[0]]).toBe(right(empty[0]));
  });

  it('stays paused after the host page was closed, and can be ended', async () => {
    const { a, b } = await begin('coop');
    await tick(5000);
    a.pause();
    await tick();
    const saved = JSON.parse(JSON.stringify(host.save()));
    a.dispose();
    host.dispose(true);
    await tick(60_000);
    host = new MatchHost(base, async () => puzzle, saved);
    cleanup.push(() => host.dispose());
    await tick(9000);
    expect(b.state.value).toMatchObject({ phase: 'paused', clock: 5000 });
    host.stop();
    await tick();
    expect(b.state.value).toMatchObject({ phase: 'done', clock: 5000 });
  });
});

describe('connections', () => {
  it('lets a dropped player return to the same seat and score', async () => {
    const { a, b, empty, right } = await begin('claim');
    b.setValue(empty[0], right(empty[0]));
    await tick();
    b.links[0].close();
    expect(b.status.value).toBe('retrying');
    a.setValue(empty[1], right(empty[1]));
    await tick(10);
    expect(b.status.value).toBe('open');
    expect(b.slot.value).toBe(2);
    expect(b.state.value!.players[1]).toMatchObject({ online: true, score: 1 });
    expect(b.board.value.values[empty[1]]).toBe(right(empty[1]));
  });

  it('carries on after the host page was closed, with every seat, score and cell', async () => {
    const { a, b, empty, right } = await begin('claim');
    b.setValue(empty[0], right(empty[0]));
    // Not the claimed digit: claiming it may rightly remove this note.
    const mark = (right(empty[0]) % 4) + 1;
    b.toggleNote(empty[2], mark);
    await tick();
    const saved = JSON.parse(JSON.stringify(host.save()));
    a.dispose();
    host.dispose(true);
    await tick(60_000);
    expect(b.status.value).toBe('retrying');
    const clock = Date.now() - saved.startAt;
    host = new MatchHost(base, async () => puzzle, saved);
    cleanup.push(() => host.dispose());
    const again = player('Ada');
    await tick(9000);
    expect(b.status.value).toBe('open');
    expect(again.slot.value).toBe(1);
    expect(b.slot.value).toBe(2);
    expect(again.state.value!.players.map((p) => p.score)).toEqual([0, 1]);
    expect(b.board.value.notes[empty[2]]).toBe(1 << (mark - 1));
    // The minute away is not counted.
    expect(Date.now() - again.startedAt.value).toBeLessThan(clock);
    empty.slice(1).forEach((c) => again.setValue(c, right(c)));
    await tick();
    expect(b.state.value!.phase).toBe('done');
  });

  it('keeps trying for as long as the host is away, and at once when woken', async () => {
    const { b } = await begin('coop');
    let up = false;
    const original = (b as any).connect;
    (b as any).connect = (sig: AbortSignal) => (up ? original(sig) : Promise.reject(new Error('away')));
    b.links[0].close();
    await tick(10 * 60_000);
    expect(b.status.value).toBe('retrying');
    up = true;
    b.wake();
    await tick(1);
    expect(b.status.value).toBe('open');
  });

  it.each([
    ['their own connection', false, null, 'offline'],
    ['the broker', true, null, 'broker'],
    ['the host', true, 2500, 'host'],
  ] as const)('tells a player when %s is the problem', async (_, online, reachedFor, trouble) => {
    let first = true;
    const c = new MatchClient((_signal, { reached }) => {
      if (first) { first = false; const [x, y] = loopback(); setTimeout(() => x.close(), 1000); return Promise.resolve(y); }
      if (!reachedFor) return Promise.reject(new Error('brokerUnreachable'));
      reached!();
      return new Promise(() => {});
    }, { key: 'x'.repeat(10), name: '', canReconnect: true, isOnline: () => Promise.resolve(online) });
    cleanup.push(() => c.dispose());
    await tick(1001);
    expect(c.status.value).toBe('retrying');
    if (reachedFor) { await tick(1500); expect(c.trouble.value).toBe(''); } // not before the host had a chance
    await tick(4000);
    expect(c.trouble.value).toBe(trouble);
  });

  it('leaves a server alone that keeps refusing, but tries at once when asked', async () => {
    const { b } = await begin('coop');
    let attempts = 0;
    (b as any).connect = () => { attempts++; return Promise.reject(new Error('brokerUnreachable')); };
    b.links[0].close();
    await tick(10 * 60_000);
    expect(attempts).toBeGreaterThan(8);
    expect(attempts).toBeLessThan(16);
    expect(b.nextTry.value).toBeGreaterThan(Date.now());
    const before = attempts;
    b.tryNow();
    await tick(1);
    expect(attempts).toBe(before + 1);
  });

  it('forgets the trouble once reconnected', async () => {
    const { b } = await begin('coop');
    const original = (b as any).connect;
    (b as any).connect = () => Promise.reject(new Error('brokerSilent'));
    b.links[0].close();
    await tick(1000);
    expect(b.trouble.value).toBe('broker');
    (b as any).connect = original;
    await tick(5000);
    expect(b.status.value).toBe('open');
    expect(b.trouble.value).toBe('');
  });

  it('replaces a connection that died during sleep', async () => {
    const { b } = await begin('coop');
    (b.links[0] as any).tx = () => {}; // looks open, reaches nobody
    b.wake();
    await tick(4500);
    expect(b.links).toHaveLength(2);
    expect(b.status.value).toBe('open');
  });

  it('paces retries when connections open but close at once', async () => {
    const { b } = await begin('coop');
    host.dispose(true);
    await tick(60_000);
    expect(b.status.value).toBe('retrying');
    expect(b.links.length).toBeGreaterThan(3);
    expect(b.links.length).toBeLessThan(15);
  });

  it('stops trying once the host closes the room', async () => {
    const { b } = await begin('coop');
    host.dispose();
    await tick(5000);
    expect(b.status.value).toBe('closed');
    expect(b.links).toHaveLength(1);
  });

  it('gives up on a first visit that fails', async () => {
    const c = new MatchClient(() => Promise.reject(new Error('no such room')), { key: 'x'.repeat(10), name: '', canReconnect: true });
    cleanup.push(() => c.dispose());
    await tick(1000);
    expect(c.status.value).toBe('lost');
    expect(c.error.value).toBe('no such room');
  });

  it('ignores malformed and out-of-range messages', async () => {
    const { a, empty } = await begin('coop');
    const l = a.links[0];
    for (const m of [null, 1, 'x', {}, { t: 'set', cell: -1, value: 1 }, { t: 'set', cell: empty[0], value: 99 },
      { t: 'set', cell: 1e9, value: 1 }, { t: 'set', cell: empty[0], value: '1' }, { t: 'note', cell: empty[0], mask: 1 << 20 }, { t: 'submit', values: 'no' }]) l.send(m);
    await tick();
    expect(a.board.value.values).toEqual(puzzle.givens);
    expect(a.state.value!.phase).toBe('playing');
  });

  it('refuses a ninth player', async () => {
    host = new MatchHost(base, async (req) => generatePuzzle(req));
    cleanup.push(() => host.dispose());
    const all = Array.from({ length: 9 }, (_, i) => player('P' + i));
    await tick();
    expect(all[7].status.value).toBe('open');
    expect(all[8].status.value).toBe('refused');
  });
});

describe('leaving', () => {
  const others = (c: MatchClient) => c.state.value!.players.map((p) => ({ name: p.name, online: p.online, left: !!p.left }));

  it('shows who went for good, and still keeps their seat', async () => {
    const { a, b, empty, right } = await begin('claim');
    b.setValue(empty[0], right(empty[0]));
    await tick();
    b.links[0].close();
    await tick(1000);
    expect(others(a)[1]).toEqual({ name: 'Bo', online: true, left: false });
    b.dispose();
    await tick(200);
    expect(others(a)[1]).toEqual({ name: 'Bo', online: false, left: true });
    const again = player('Bo');
    await tick();
    expect(others(a)[1]).toEqual({ name: 'Bo', online: true, left: false });
    expect(again.state.value!.players[1].score).toBe(1);
  });

  it('says no goodbye when moving to another window', async () => {
    const { a, b } = await begin('coop');
    b.dispose(true);
    await tick(200);
    expect(others(a)[1]).toEqual({ name: 'Bo', online: false, left: false });
  });

  it('frees the seat of a player who leaves while the puzzle is being created', async () => {
    let done = (_: Puzzle) => {};
    host = new MatchHost(base, () => new Promise((r) => (done = r)));
    cleanup.push(() => host.dispose());
    const a = player('Ada');
    const b = player('Bo');
    await tick();
    const started = host.start();
    await tick();
    b.dispose();
    await tick(200);
    done(generatePuzzle({ shape: 'classic', n: 4, difficulty: 'easy', seed: 'x' }));
    await started;
    await tick(3000);
    expect(others(a)).toEqual([{ name: 'Ada', online: true, left: false }]);
  });

  it('is not undone by a welcome that was already on its way', async () => {
    host = new MatchHost(base, async (req) => generatePuzzle(req));
    cleanup.push(() => host.dispose());
    const [mine, theirs] = loopback();
    const c = new MatchClient(async () => mine, { key: 'k'.repeat(10), name: 'Bo', canReconnect: true });
    await tick();
    c.dispose();
    theirs.send({ t: 'welcome', slot: 1 });
    await tick();
    expect(c.status.value).toBe('connecting');
  });
});

describe('help with notes', () => {
  /** Two empty cells that see each other. */
  const pair = (c: MatchClient, empty: number[]) => {
    const L = c.layout.value!;
    const x = empty.find((i) => empty.some((o) => L.peerSet[i].has(o)))!;
    return [x, empty.find((o) => L.peerSet[x].has(o))!];
  };

  for (const mode of ['coop', 'race', 'claim'] as const) for (const outdated of OUTDATED)
    it(`${mode}: the room decides that outdated notes ${outdated}`, async () => {
      const { a, b, empty, right } = await begin(mode, { outdated });
      const [x, y] = pair(a, empty);
      const v = right(x);
      const noted = mode === 'coop' ? [a] : [a, b];
      for (const p of noted) p.toggleNote(y, v);
      await tick();
      a.setValue(x, v);
      if (mode === 'race') b.setValue(x, v);
      await tick();
      for (const p of [a, b]) {
        expect(p.board.value.values[x]).toBe(v);
        expect(p.board.value.notes[y]).toBe(outdated === 'remove' ? 0 : bit(v));
        expect(outdatedNotes(p.layout.value!, p.board.value.values, p.board.value.notes).get(y) ?? 0).toBe(outdated === 'remove' ? 0 : bit(v));
      }
      // Someone who joins later sees the same.
      if (mode !== 'coop') return;
      const late = player('Cy');
      await tick();
      expect(late.board.value.notes).toEqual(a.board.value.notes);
    });

  it('has no filling or clearing where the room does without', async () => {
    for (const mode of ['coop', 'race', 'claim'] as const) {
      const { a, empty } = await begin(mode, { fillNotes: false });
      a.toggleNote(empty[0], 1);
      const { notes } = a.board.value;
      a.fillNotes();
      a.clearNotes();
      expect(a.board.value.notes).toBe(notes);
    }
  });

  it('gives rooms from before these options the previous behaviour', async () => {
    await begin('coop');
    const saved = host.save();
    const { outdated: _, fillNotes: __, ...old } = saved.config;
    host = new MatchHost(base, async (req) => generatePuzzle(req), { ...saved, config: old as MatchConfig });
    cleanup.push(() => host.dispose());
    expect(host.save().config).toMatchObject({ outdated: 'remove', fillNotes: true });
  });
});
