import { formatBytes, outputName } from '../lib/format';
import { backgroundFor, draw, encode, largestScale, openPicture } from './canvas';
import { find, toolRoot, UserFacingError } from './dom';
import { setupWorkbench, type JobResult } from './workbench';

const root = toolRoot();
const format = find<HTMLSelectElement>(root, '#format');
const maxWidth = find<HTMLInputElement>(root, '#width');

async function convertFile(file: File): Promise<JobResult> {
  const limit = maxWidth.value === '' ? Infinity : Number(maxWidth.value);
  if (!(limit >= 1)) throw new UserFacingError('Enter a width of 1 pixel or more, or leave it empty.');
  const picture = await openPicture(file);
  try {
    const canvas = draw(picture, Math.min(largestScale(picture), limit / picture.width), backgroundFor(format.value));
    const blob = await encode(canvas, format.value);
    return {
      blob,
      name: outputName(file.name, 'converted', format.value),
      notes: [`${canvas.width} × ${canvas.height} pixels, ${formatBytes(blob.size)}`],
    };
  } finally {
    picture.close();
  }
}

const { redo } = setupWorkbench(root, convertFile);
for (const input of [format, maxWidth]) input.addEventListener('change', redo);
