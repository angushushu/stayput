import type { Reply, Report, Request } from '../workers/protocol';
import { UserFacingError } from './dom';

interface Pending {
  resolve(result: unknown): void;
  reject(error: Error): void;
  report: Report;
}

function toError(reply: Extract<Reply, { type: 'failed' }>): Error {
  console.error(reply.message);
  return new UserFacingError(reply.isDownload
    ? 'The model could not be loaded. Check your connection and try again.'
    : 'The model could not process this file. It may be too large for this device.');
}

/** Starts the worker on first use, so pages load nothing extra until then. */
export function createWorkerClient(start: () => Worker) {
  const pending = new Map<number, Pending>();
  let worker: Worker | null = null;
  let nextId = 0;

  const open = (): Worker => {
    const opened = start();
    opened.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
      const request = pending.get(data.id);
      if (!request) return;
      if (data.type === 'progress') return request.report(data.message);
      pending.delete(data.id);
      if (data.type === 'done') request.resolve(data.result);
      else request.reject(toError(data));
    });
    opened.addEventListener('error', (event) => {
      event.preventDefault();
      const failure = toError({ id: 0, type: 'failed', isDownload: !event.message, message: event.message || 'Worker did not start' });
      pending.forEach((request) => request.reject(failure));
      pending.clear();
      opened.terminate();
      worker = null; // The next request starts a fresh one.
    });
    return opened;
  };

  return <T>(task: string, payload: unknown, report: Report): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      worker ??= open();
      nextId += 1;
      pending.set(nextId, { resolve: resolve as (result: unknown) => void, reject, report });
      worker.postMessage({ id: nextId, task, payload } satisfies Request);
    });
}
