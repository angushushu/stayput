/** Messages between a page and its worker. */
export interface Request {
  id: number;
  task: string;
  payload: unknown;
}

export type Reply =
  | { id: number; type: 'progress'; message: string }
  | { id: number; type: 'done'; result: unknown }
  | { id: number; type: 'failed'; isDownload: boolean; message: string };

export type Report = (message: string) => void;

/** Loading the model failed, as opposed to running it. */
export class DownloadError extends Error {
  override name = 'DownloadError';
}

type Handlers = Readonly<Record<string, (payload: never, report: Report) => Promise<unknown>>>;

/** Runs requests one after another, because each model uses all the memory it can get. */
export function serve(handlers: Handlers): void {
  let queue = Promise.resolve();
  const reply = (message: Reply): void => self.postMessage(message);
  self.addEventListener('message', ({ data: { id, task, payload } }: MessageEvent<Request>) => {
    queue = queue.then(async () => {
      try {
        const result = await handlers[task]!(payload as never, (message) => reply({ id, type: 'progress', message }));
        reply({ id, type: 'done', result });
      } catch (error) {
        reply({ id, type: 'failed', isDownload: error instanceof DownloadError, message: String(error) });
      }
    });
  });
}
