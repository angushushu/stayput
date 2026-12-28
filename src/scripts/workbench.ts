/** Shared behaviour for tools that turn each file into one result. */
import { decodeDataUrl } from '../lib/format';
import { acceptFiles, copyText, describeError, element, find, UserFacingError } from './dom';

export interface JobResult {
  name: string;
  /** Short facts about the result, shown under the file name. */
  notes: string[];
  blob?: Blob;
  downloadLabel?: string;
  /** Shown in a box with a Copy button. */
  text?: string;
  /** The picture or recording that was read, so it can be compared with the text. */
  original?: Blob;
}

/** A sample file. It is loaded as code, because the page is not allowed to make other requests. */
export interface Example {
  name: string;
  load: () => Promise<{ default: string }>;
}

/** `report` shows progress, such as a model download. */
export type Job = (file: File, report: (message: string) => void) => Promise<JobResult>;

export interface Workbench {
  add(files: readonly File[]): void;
  /** Starts every file again, for when settings change. */
  redo(): void;
}

const MAX_FILE_BYTES = 200_000_000;

function renderResult({ name, notes, blob, text, downloadLabel = 'Download' }: JobResult, url: string | null): HTMLLIElement {
  const body = element('div', {}, element('strong', { textContent: name }), ...notes.map((note) => element('p', { textContent: note })));
  if (text !== undefined) {
    const box = element('textarea', { value: text, rows: Math.min(14, Math.max(3, text.split('\n').length + 1)), ariaLabel: `Text from ${name}` });
    const copy = element('button', { type: 'button', textContent: 'Copy text' });
    copy.addEventListener('click', () => void copyText(copy, box.value));
    body.append(box, copy);
  }
  const item = element('li', {}, body);
  if (url && blob?.type.startsWith('image/')) item.prepend(element('img', { src: url, alt: '' }));
  if (url) item.append(element('a', { className: 'button', href: url, download: name, textContent: downloadLabel }));
  return item;
}

function renderOriginal(original: Blob, src: string): HTMLElement {
  return original.type.startsWith('image/')
    ? element('img', { src, alt: '' })
    : element('audio', { src, controls: true });
}

const renderError = (name: string, message: string): HTMLLIElement =>
  element('li', { className: 'failed' },
    element('div', {}, element('strong', { textContent: name }), element('p', { textContent: message })));

export function setupWorkbench(root: HTMLElement, job: Job, example?: Example): Workbench {
  const status = find<HTMLElement>(root, '.status');
  const list = find<HTMLUListElement>(root, '.results');
  const clear = find<HTMLButtonElement>(root, '.clear');
  let files: readonly File[] = [];
  let urls: readonly string[] = [];
  let currentRun = 0;
  let [finished, succeeded] = [0, 0];
  // One at a time: several large files at once can exhaust memory on phones.
  let queue = Promise.resolve();

  const show = (run: number, message: string): void => {
    if (run === currentRun) status.textContent = message;
  };

  const processOne = async (file: File, run: number): Promise<void> => {
    if (run !== currentRun) return;
    const prefix = files.length > 1 ? `${finished + 1} of ${files.length}: ` : '';
    show(run, `${prefix}Working…`);
    try {
      if (file.size > MAX_FILE_BYTES) throw new UserFacingError('This file is over 200 MB, which is too large here.');
      const result = await job(file, (message) => show(run, prefix + message));
      if (run !== currentRun) return;
      const url = result.blob ? URL.createObjectURL(result.blob) : null;
      if (url) urls = [...urls, url];
      const item = renderResult(result, url);
      if (result.original) {
        const src = URL.createObjectURL(result.original);
        urls = [...urls, src];
        item.prepend(renderOriginal(result.original, src));
      }
      list.append(item);
      succeeded += 1;
    } catch (error) {
      if (run !== currentRun) return;
      list.append(renderError(file.name, describeError(error)));
    }
    finished += 1;
    show(run, `${succeeded} of ${files.length} ready.`);
  };

  const enqueue = (added: readonly File[]): void => {
    const run = currentRun;
    for (const file of added) queue = queue.then(() => processOne(file, run));
  };

  const restart = (next: readonly File[]): void => {
    currentRun += 1;
    [finished, succeeded] = [0, 0];
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
    list.replaceChildren();
    status.textContent = '';
    files = next;
    clear.hidden = files.length === 0;
    enqueue(files);
  };

  const add = (added: readonly File[]): void => {
    if (added.length === 0) return;
    files = [...files, ...added];
    clear.hidden = false;
    enqueue(added);
  };

  if (example) {
    const button = find<HTMLButtonElement>(root, '.example');
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const decoded = decodeDataUrl((await example.load()).default);
        if (!decoded) throw new Error('The example is not a base64 data URL.');
        add([new File([decoded.bytes], example.name, { type: decoded.type })]);
      } catch (error) {
        console.error(error);
        status.textContent = 'The example could not be loaded. Check your connection and try again.';
      } finally {
        button.disabled = false;
      }
    });
  }

  clear.addEventListener('click', () => restart([]));
  acceptFiles(root, add);
  return { add, redo: () => restart(files) };
}
