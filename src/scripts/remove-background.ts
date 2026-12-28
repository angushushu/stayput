import { formatBytes, outputName } from '../lib/format';
import { removeBackground } from './ai-client';
import { encode, readPixels } from './canvas';
import { element, toolRoot } from './dom';
import { setupWorkbench } from './workbench';

setupWorkbench(toolRoot(), async (file, report) => {
  const { data, width, height } = await removeBackground(await readPixels(file), report);
  const canvas = element('canvas', { width, height });
  canvas.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0);
  const blob = await encode(canvas, 'image/png');
  return { blob, name: outputName(file.name, 'cutout', 'image/png'), notes: [`${width} × ${height} pixels, ${formatBytes(blob.size)}`] };
}, { name: 'portrait.jpg', load: () => import('../assets/examples/portrait.jpg?inline') });
