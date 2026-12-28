import { describe, label } from './ai-client';
import { readPixels } from './canvas';
import { toolRoot } from './dom';
import { setupModelChoice } from './model-choice';
import { setupWorkbench } from './workbench';

const MAX_SIDE = 1024;
const root = toolRoot();
const quality = setupModelChoice(root);

const { redo } = setupWorkbench(root, async (file, report) => {
  const pixels = await readPixels(file, MAX_SIDE, '#fff');
  if (await quality() === 'best') return { name: file.name, original: file, notes: [], text: await describe(pixels, report) };
  const labels = await label(pixels, report);
  return { name: file.name, original: file, notes: labels.map(({ label: name, score }) => `${name}: ${Math.round(score * 100)}%`) };
}, { name: 'cat.jpg', load: () => import('../assets/examples/cat.jpg?inline') });
root.querySelector('#model')!.addEventListener('change', redo);
