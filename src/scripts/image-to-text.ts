import { grayFromRgba } from '../lib/ocr/gray';
import { readPixels } from './canvas';
import { toolRoot } from './dom';
import { setupWorkbench } from './workbench';
import { createWorkerClient } from './worker-client';

/** Enough for small print on a full page, without filling a phone's memory. */
const MAX_SIDE = 4000;
const call = createWorkerClient(() => new Worker(new URL('../workers/ocr.worker.ts', import.meta.url), { type: 'module' }));

setupWorkbench(toolRoot(), async (file, report) => {
  const { data, width, height } = await readPixels(file, MAX_SIDE, '#fff');
  const text = await call<string>('read', grayFromRgba(data, width, height), report);
  return text ? { name: file.name, notes: [], text } : { name: file.name, notes: ['No readable text was found in this image.'] };
});
