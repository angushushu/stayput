import { compressToTarget } from '../lib/compress';
import { formatBytes, MAX_TARGET_KB, MIN_TARGET_KB, outputName, parseTargetKb } from '../lib/format';
import { detectMime, stripMetadata } from '../lib/metadata';
import { backgroundFor, draw, encode, largestScale, openPicture, type Picture } from './canvas';
import { find, toolRoot, UserFacingError } from './dom';
import { setupWorkbench, type JobResult } from './workbench';

const root = toolRoot();
const settings = find<HTMLFormElement>(root, 'form');
const targetInput = find<HTMLInputElement>(settings, '#target');
const formatInput = find<HTMLSelectElement>(settings, '#format');

function encodeWith(picture: Picture, type: string) {
  // Most attempts only change the quality, so the drawing is reused until the scale changes.
  let drawn: { scale: number; canvas: HTMLCanvasElement } | null = null;
  return (quality: number, scale: number): Promise<Blob> => {
    if (drawn?.scale !== scale) drawn = { scale, canvas: draw(picture, scale, backgroundFor(type)) };
    return encode(drawn.canvas, type, quality);
  };
}

async function compressFile(file: File): Promise<JobResult> {
  const targetBytes = parseTargetKb(targetInput.value);
  if (targetBytes === null) throw new UserFacingError(`Enter a target from ${MIN_TARGET_KB} to ${MAX_TARGET_KB} KB.`);
  const type = formatInput.value;
  const name = outputName(file.name, 'compressed', type);

  if (file.size <= targetBytes) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (detectMime(bytes) === type) {
      const blob = new Blob([stripMetadata(bytes).bytes], { type });
      return { blob, name, notes: [`${formatBytes(blob.size)}. Already small enough, so the quality is unchanged.`] };
    }
  }

  const picture = await openPicture(file);
  try {
    const { output, scale } = await compressToTarget(encodeWith(picture, type), { targetBytes, maxScale: largestScale(picture) });
    const size = `${Math.round(picture.width * scale)} × ${Math.round(picture.height * scale)} pixels`;
    return {
      blob: output,
      name,
      notes: [`${formatBytes(file.size)} to ${formatBytes(output.size)}`, scale < 1 ? `Resized to ${size}` : `${size}, same as the original`],
    };
  } finally {
    picture.close();
  }
}

const { redo } = setupWorkbench(root, compressFile);

function syncPresets(): void {
  settings.querySelectorAll<HTMLButtonElement>('[data-kb]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset['kb'] === targetInput.value));
  });
}

settings.addEventListener('submit', (event) => event.preventDefault());
settings.addEventListener('change', () => {
  syncPresets();
  redo();
});
settings.addEventListener('click', (event) => {
  const preset = (event.target as Element).closest<HTMLButtonElement>('[data-kb]');
  if (!preset) return;
  targetInput.value = preset.dataset['kb'] ?? targetInput.value;
  syncPresets();
  redo();
});
