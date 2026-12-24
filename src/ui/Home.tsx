import { useRef, useState } from 'preact/hooks';
import { generateAsync } from '../engine/generate-async';
import { randomCode } from '../engine/rng';
import { createGame, deleteGame, getRecord, listGames, load, save, type SavedGame } from '../game/storage';
import { isValidChoice } from '../engine/variants';
import { confirmThen, formatTime, Icon } from './common';
import { Lines } from './Lines';
import { describe, PuzzlePicker, thumbLayout, type Choice } from './Picker';
import { ReturnToRoom } from './ReturnToRoom';
import { go } from './router';

export function loadChoice(): Choice {
  const c = load<Choice>('choice', { shape: 'classic', n: 9, difficulty: 'medium' });
  return isValidChoice(c.shape, c.n, c.difficulty) ? c : { shape: 'classic', n: 9, difficulty: 'medium' };
}

export function useNewGame() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const start = async (choice: Choice) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const { shape, n, difficulty, christmas } = choice;
      const g = createGame(await generateAsync({ shape, n, difficulty, christmas, seed: randomCode(12) }));
      go('play/' + g.id);
    } catch (e) {
      setError(`Could not create a puzzle: ${e instanceof Error ? e.message : e}`);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, error, start };
}

const progress = (g: SavedGame) => {
  const open = g.puzzle.givens.filter((v) => !v).length;
  return Math.round((100 * g.board.values.filter((v, i) => v && !g.puzzle.givens[i]).length) / open);
};

export function Home() {
  const [choice, setChoice] = useState(loadChoice);
  const [games, setGames] = useState(listGames);
  const { busy, error, start } = useNewGame();
  const record = getRecord(choice);
  return (
    <main class="page">
      <ReturnToRoom />
      {games.length > 0 && (
        <section>
          <h2>Continue</h2>
          <ul class="saved">
            {games.map((g) => (
              <li key={g.id}>
                <a href={'#/play/' + g.id}>
                  <Lines L={thumbLayout(g.puzzle.shape, g.puzzle.n)} thumb />
                  <span>{describe(g.puzzle)}<small>{progress(g)}% filled, {formatTime(g.elapsed)}</small></span>
                </a>
                <button type="button" class="btn icon-only quiet" aria-label={`Delete ${describe(g.puzzle)}`}
                  onClick={() => confirmThen('Delete this game?', 'Its progress cannot be restored.', 'Delete', () => { deleteGame(g.id); setGames(listGames()); })}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>New puzzle</h2>
        <PuzzlePicker value={choice} onChange={(c) => { setChoice(c); save('choice', c); }} />
        <div class="row start">
          <button type="button" class="btn primary big" disabled={busy} onClick={() => start(choice)}>{busy ? 'Creating puzzle…' : 'Start puzzle'}</button>
          {record.solved > 0 && <span class="muted">Solved {record.solved}×{record.best !== null && `, best ${formatTime(record.best)}`}</span>}
        </div>
        {error && <p class="error" role="alert">{error}</p>}
      </section>
    </main>
  );
}
