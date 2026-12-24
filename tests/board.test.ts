import { expect, it } from 'vitest';
import { buildLayout } from '../src/engine/layout';
import { clearNotes, conflicts, fillNotes, newBoard, redo, setNote, setValue, undo } from '../src/game/board';

const L = buildLayout({ n: 4, boxW: 2, boxH: 2, grids: [[0, 0]] });
const givens = [1, ...new Array(15).fill(0)];

it('clears matching notes in the same houses and restores them on undo', () => {
  let b = setNote(newBoard(givens), 1, 0b0110);
  b = setNote(b, 15, 0b0010);
  const before = b;
  b = setValue(L, b, 2, 2);
  expect(b.notes[1]).toBe(0b0100);
  expect(b.notes[15]).toBe(0b0010);
  expect(undo(b).notes).toEqual(before.notes);
  expect(undo(b).values).toEqual(before.values);
  expect(redo(undo(b)).values).toEqual(b.values);
});

it('never changes givens', () => {
  const b = newBoard(givens);
  expect(setValue(L, b, 0, 3)).toBe(b);
  expect(setNote(b, 0, 1)).toBe(b);
});

it('clears all notes in one undoable step and keeps digits', () => {
  const b = setValue(L, fillNotes(L, newBoard(givens)), 1, 2);
  const cleared = clearNotes(b);
  expect(cleared.notes.some(Boolean)).toBe(false);
  expect(cleared.values).toEqual(b.values);
  expect(undo(cleared).notes).toEqual(b.notes);
  expect(clearNotes(cleared)).toBe(cleared);
});

it('finds conflicts and fills notes from what is visible', () => {
  const b = setValue(L, newBoard(givens), 1, 1);
  expect([...conflicts(L, b.values)]).toEqual([0, 1]);
  expect(fillNotes(L, newBoard(givens)).notes.slice(0, 2)).toEqual([0, 0b1110]);
});
