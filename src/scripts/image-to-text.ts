import { readPixels } from './canvas';
import { toolRoot } from './dom';
import { setupModelChoice } from './model-choice';
import { setupWorkbench } from './workbench';
import { createWorkerClient } from './worker-client';

/** Enough for small print on a full page, without filling a phone's memory. */
const MAX_SIDE = 4000;
const call = createWorkerClient(() => new Worker(new URL('../workers/ocr.worker.ts', import.meta.url), { type: 'module' }));

const root = toolRoot();
const quality = setupModelChoice(root);

const { redo } = setupWorkbench(root, async (file, report) => {
  const { data, width, height } = await readPixels(file, MAX_SIDE, '#fff');
  const text = await call<string>('read', { data, width, height, quality: await quality() }, report);
  return { name: file.name, original: file, ...(text ? { notes: [], text } : { notes: ['No readable text was found in this image.'] }) };
}, { name: 'receipt.png', load: () => import('../assets/examples/receipt.png?inline') });
root.querySelector('#model')!.addEventListener('change', redo);
