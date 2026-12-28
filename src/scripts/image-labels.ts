import { label } from './ai-client';
import { readPixels } from './canvas';
import { toolRoot } from './dom';
import { setupWorkbench } from './workbench';

const MAX_SIDE = 1024;

setupWorkbench(toolRoot(), async (file, report) => {
  const labels = await label(await readPixels(file, MAX_SIDE, '#fff'), report);
  return { name: file.name, original: file, notes: labels.map(({ label: name, score }) => `${name}: ${Math.round(score * 100)}%`) };
}, { name: 'cat.jpg', load: () => import('../assets/examples/cat.jpg?inline') });
