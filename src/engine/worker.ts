import { generatePuzzle, type PuzzleRequest } from './generator';

self.onmessage = (e: MessageEvent<PuzzleRequest>) => {
  try {
    const puzzle = generatePuzzle(e.data, (progress) => self.postMessage({ progress }));
    self.postMessage({ puzzle });
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
