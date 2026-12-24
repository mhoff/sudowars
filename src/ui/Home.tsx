import { useEffect, useRef, useState } from 'preact/hooks';
import { generateAsync } from '../engine/generate-async';
import { randomCode } from '../engine/rng';
import { createGame, deleteGame, getRecord, listGames, load, save, type SavedGame } from '../game/storage';
import { messageOf } from '../errors';
import { errorText, percent, t } from '../i18n';
import { appLink, findInviteBase } from '../net/brokers';
import { isValidChoice, symbolsOf } from '../engine/variants';
import { confirmThen, formatTime, Icon, ShareButton } from './common';
import { InstallButton } from './Install';
import { Lines } from './Lines';
import { choiceFromQuery, choiceQuery, describe, PuzzlePicker, thumbLayout, type Choice } from './Picker';
import { ReturnToRoom } from './ReturnToRoom';
import { go, route } from './router';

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
      const { shape, n, difficulty } = choice;
      const g = createGame(await generateAsync({ shape, n, difficulty, symbols: symbolsOf(choice), seed: randomCode(12) }));
      go('play/' + g.id);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, error: error && t().puzzle.failed(errorText(error)), start };
}

const progress = (g: SavedGame) => {
  const open = g.puzzle.givens.filter((v) => !v).length;
  return percent(g.board.values.filter((v, i) => v && !g.puzzle.givens[i]).length / open);
};

export function Home() {
  // The address holds the choice, so it can be shared, bookmarked and reloaded.
  const linked = choiceFromQuery(route.value.query);
  const choice = linked ?? loadChoice();
  const show = (c: Choice) => go('?' + choiceQuery(c), true);
  useEffect(() => { void findInviteBase(); }, []);
  useEffect(() => { if (!linked) show(choice); }, [linked]);
  const [games, setGames] = useState(listGames);
  const { busy, error, start } = useNewGame();
  const record = getRecord(choice);
  return (
    <main class="page">
      <ReturnToRoom />
      {games.length > 0 && (
        <section>
          <h2>{t().home.continue}</h2>
          <ul class="saved">
            {games.map((g) => (
              <li key={g.id}>
                <a href={'#/play/' + g.id}>
                  <Lines L={thumbLayout(g.puzzle.shape, g.puzzle.n)} thumb />
                  <span>{describe(g.puzzle)}<small>{t().home.progress(progress(g), formatTime(g.elapsed))}</small></span>
                </a>
                <button type="button" class="btn icon-only quiet" aria-label={t().home.deleteGame(describe(g.puzzle))}
                  onClick={() => confirmThen(t().home.deleteTitle, t().home.deleteBody, t().home.delete, () => { deleteGame(g.id); setGames(listGames()); })}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>{t().home.newPuzzle}</h2>
        <PuzzlePicker value={choice} onChange={(c) => { save('choice', c); show(c); }} />
        <div class="row start">
          <button type="button" class="btn primary big" disabled={busy} onClick={() => { save('choice', choice); void start(choice); }}>{busy ? t().puzzle.creating : t().home.start}</button>
          <ShareButton link={() => appLink('?' + choiceQuery(choice))} text={describe(choice)} />
          {record.solved > 0 && <span class="muted">{t().home.record(record.solved, record.best === null ? null : formatTime(record.best))}</span>}
        </div>
        {error && <p class="error" role="alert">{error}</p>}
      </section>
      <InstallButton />
    </main>
  );
}
