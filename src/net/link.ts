import { AppError, type ErrorCode } from '../errors';

/** A reliable, ordered, two-way message channel to one other device. */
export class Link {
  private queue: unknown[] = [];
  private handler: ((msg: unknown) => void) | null = null;
  private closers = new Set<() => void>();
  closed = false;

  constructor(private readonly tx: (msg: unknown) => void, private readonly shutdown: () => void = () => {}) {}

  send(msg: unknown): void {
    if (this.closed) return;
    try { this.tx(msg); } catch { this.close(); }
  }

  /** Messages that arrive before a handler is attached are kept. */
  onMessage(fn: (msg: unknown) => void): void {
    this.handler = fn;
    this.queue.splice(0).forEach(fn);
  }

  onClose(fn: () => void): void {
    if (this.closed) fn();
    else this.closers.add(fn);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try { this.shutdown(); } catch { /* already gone */ }
    this.closers.forEach((f) => f());
    this.closers.clear();
  }

  /** Called by transports when data arrives. */
  receive(msg: unknown): void {
    if (this.closed) return;
    if (this.handler) this.handler(msg);
    else this.queue.push(msg);
  }
}

/** Two connected links in the same page; the host uses one to play in its own match. */
export function loopback(): [Link, Link] {
  let a: Link;
  let b: Link;
  const deliver = (to: () => Link) => (msg: unknown) => {
    const copy = JSON.stringify(msg);
    queueMicrotask(() => to().receive(JSON.parse(copy)));
  };
  a = new Link(deliver(() => b), () => b.close());
  b = new Link(deliver(() => a), () => a.close());
  return [a, b];
}

export interface HostEndpoint {
  /** Checks the connection to the broker after this device was asleep. */
  wake?(): void;
  close(): void;
}

export interface JoinOptions {
  /** The room is known to exist, so a host that does not answer is probably just asleep. */
  returning?: boolean;
  /** Called when the broker answers. From then on, only the host is missing. */
  reached?: () => void;
}

/**
 * A way for devices to find each other by room code. To add another channel
 * (say, a native Bluetooth bridge), implement this and register it in brokers.ts.
 */
export interface Broker {
  /** `token` proves ownership of the room code when the host comes back to it. `onError` gets an error code or a library's message, and an empty one when all is well again. */
  host(room: string, token: string, onLink: (link: Link) => void, onError: (error: string) => void): Promise<HostEndpoint>;
  join(room: string, signal: AbortSignal, opts?: JoinOptions): Promise<Link>;
}

export const JOIN_TIMEOUT = 30_000;

export function withTimeout<T>(p: Promise<T>, ms: number, code: ErrorCode, cleanup?: () => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const end = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(t);
      fn();
    };
    const fail = (e: unknown) => end(() => { cleanup?.(); reject(e); });
    const t = setTimeout(() => fail(new AppError(code)), ms);
    signal?.addEventListener('abort', () => fail(new AppError('cancelled')), { once: true });
    p.then((v) => end(() => resolve(v)), fail);
  });
}
