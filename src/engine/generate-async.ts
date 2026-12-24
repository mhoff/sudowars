import { AppError } from '../errors';
import type { Puzzle, PuzzleRequest } from './generator';

/** Generates off the main thread. Aborting the signal stops the worker. */
export function generateAsync(req: PuzzleRequest, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<Puzzle> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const stop = () => worker.terminate();
    signal?.addEventListener('abort', () => { stop(); reject(new DOMException('Cancelled', 'AbortError')); }, { once: true });
    worker.onmessage = (e) => {
      if (e.data.progress !== undefined) return onProgress?.(e.data.progress);
      stop();
      if (e.data.puzzle) resolve(e.data.puzzle);
      else reject(new Error(e.data.error));
    };
    worker.onerror = (e) => { stop(); reject(e.message ? new Error(e.message) : new AppError('generatorFailed')); };
    worker.postMessage(req);
  });
}
