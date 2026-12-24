import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { buildLayout } from '../engine/layout';
import { findHint, type Hint } from '../engine/logic';
import { bit } from '../engine/solver';
import { symbolsOf } from '../engine/variants';
import * as B from '../game/board';
import { settings } from '../game/settings';
import { loadGame, recordSolve, storageFailed, storeGame, type SavedGame } from '../game/storage';
import { t } from '../i18n';
import { Board } from './Board';
import { formatTime, Icon, Overlay, useTick } from './common';
import { useNewGame } from './Home';
import { useBoardInput } from './input';
import { Pad } from './Pad';
import { describe } from './Picker';
import { SymbolStyle, symbolName } from './Symbols';

export function Solo({ id }: { id: string }) {
  const initial = useMemo(() => loadGame(id), [id]);
  if (!initial) return <main class="page"><h2>{t().solo.notFound}</h2><p>{t().solo.notFoundBody}</p><a class="btn" href="#/">{t().common.backToStart}</a></main>;
  return <SymbolStyle set={symbolsOf(initial.puzzle)}><SoloGame key={id} initial={initial} /></SymbolStyle>;
}

function hintText({ cell, value, reason }: Hint, values: number[], name: (v: number) => string): string {
  const text = t().hint;
  switch (reason.kind) {
    case 'wrong': return text.wrong(name(values[cell]));
    case 'house': return text.house(name(value), reason.house, reason.lead);
    case 'cell': return text.cell(name(value), reason.lead);
    case 'none': return text.none(name(value));
  }
}

function SoloGame({ initial }: { initial: SavedGame }) {
  const [game, setGame] = useState(initial);
  const [paused, setPaused] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [isBest, setIsBest] = useState(false);
  const fresh = useNewGame();
  const { puzzle, board } = game;
  const name = (v: number) => symbolName(v, symbolsOf(puzzle));
  const L = useMemo(() => buildLayout(puzzle.spec), [puzzle]);
  const running = !paused && !game.finished;

  // The clock runs from a mark so it stays right even if ticks are delayed.
  const mark = useRef(Date.now());
  const current = useRef(game);
  current.current = game;
  const active = useRef(running);
  const elapsed = () => current.current.elapsed + (active.current ? Date.now() - mark.current : 0);
  const persist = () => {
    const g = current.current;
    if (!g.finished) storeGame({ ...g, elapsed: elapsed(), updatedAt: Date.now() });
  };
  const settle = () => {
    const g = { ...current.current, elapsed: elapsed() };
    mark.current = Date.now();
    current.current = g;
    return g;
  };
  const setRunning = (on: boolean) => {
    const g = settle();
    active.current = on;
    setGame(g);
    setPaused(!on);
  };
  useTick(1000, running);
  useEffect(() => {
    const hide = () => { if (document.hidden) { persist(); if (!current.current.finished) setRunning(false); } };
    document.addEventListener('visibilitychange', hide);
    addEventListener('pagehide', persist);
    return () => { persist(); document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', persist); };
  }, []);

  const update = (next: B.BoardState, extra: Partial<SavedGame> = {}) => {
    if (next === board) return;
    const g: SavedGame = { ...settle(), ...extra, board: next, updatedAt: Date.now() };
    g.finished = B.isCorrect(next.values, puzzle.solution);
    if (g.finished) { active.current = false; setIsBest(recordSolve(g)); }
    current.current = g;
    storeGame(g);
    setGame(g);
    setHint(null);
  };

  const { showMistakes, tidyNotes } = settings.value;
  const actions = {
    value: (c: number, v: number) => {
      const wrong = v !== 0 && v !== puzzle.solution[c];
      update(B.setValue(L, board, c, v, tidyNotes), wrong ? { mistakes: game.mistakes + 1 } : {});
    },
    note: (c: number, v: number) => update(B.setNote(board, c, board.notes[c] ^ bit(v))),
    undo: () => update(B.undo(board)),
    redo: () => update(B.redo(board)),
    hint: () => {
      const wrong = board.values.findIndex((v, i) => v && v !== puzzle.solution[i]);
      const h: Hint | null = wrong >= 0
        ? { cell: wrong, value: 0, area: [], reason: { kind: 'wrong' } }
        : findHint(L, board.values, puzzle.solution);
      if (!h) return;
      input.select(h.cell);
      setHint(h);
      const g = { ...current.current, hints: game.hints + 1 };
      current.current = g;
      setGame(g);
    },
  };
  const input = useBoardInput(L, board, actions, running);

  const bad = useMemo(() => {
    const s = B.conflicts(L, board.values);
    if (showMistakes) board.values.forEach((v, i) => v && v !== puzzle.solution[i] && s.add(i));
    return s;
  }, [L, board.values, showMistakes]);
  const stuck = !game.finished && B.isFull(board.values);

  return (
    <main class="play">
      <div class="bar">
        <a class="btn icon-only quiet" href="#/" aria-label={t().common.backToStart}><Icon name="back" /></a>
        <span class="what">{describe(puzzle)}</span>
        <span class="time">{formatTime(elapsed())}</span>
        {!game.finished && <button type="button" class="btn icon-only quiet" aria-label={paused ? t().common.resume : t().common.pause} onClick={() => setRunning(paused)}><Icon name={paused ? 'play' : 'pause'} /></button>}
      </div>
      <div class="stage">
        <Board L={L} givens={board.givens} values={paused ? board.values.map(() => 0) : board.values} notes={paused ? board.values.map(() => 0) : board.notes}
          selected={input.selected} digit={paused ? 0 : input.digit} bad={paused ? new Set() : bad} onTap={input.tap} area={hint?.area} />
        {paused && <Overlay><h2>{t().common.paused}</h2><button type="button" class="btn primary big" onClick={() => setRunning(true)}>{t().common.resume}</button></Overlay>}
      </div>
      <aside class="side">
        <div class="message" aria-live="polite">
          {storageFailed.value ? <p class="error">{t().solo.notSaving}</p>
            : hint ? (
              <p>{hintText(hint, board.values, name)} {hint.value > 0 && <button type="button" class="link" onClick={() => actions.value(hint.cell, hint.value)}>{t().solo.fillIn}</button>}</p>
            ) : stuck ? <p>{t().common.somethingWrong}</p> : null}
        </div>
        {game.finished ? (
          <div class="done">
            <h2>{t().solo.solvedIn(formatTime(game.elapsed))}</h2>
            <p>{isBest && `${t().solo.best} `}{t().solo.summary(game.mistakes, game.hints)}</p>
            <button type="button" class="btn primary big" disabled={fresh.busy} onClick={() => fresh.start(puzzle)}>{fresh.busy ? t().puzzle.creating : t().solo.again}</button>
            <a class="btn" href="#/">{t().solo.different}</a>
          </div>
        ) : (
          <Pad L={L} input={input} disabled={!running} canUndo={board.undo.length > 0} canRedo={board.redo.length > 0}
            onUndo={actions.undo} onRedo={actions.redo} onFill={() => update(B.fillNotes(L, board))} onClear={() => update(B.clearNotes(board))} hasNotes={board.notes.some(Boolean)} onHint={actions.hint} />
        )}
      </aside>
    </main>
  );
}
