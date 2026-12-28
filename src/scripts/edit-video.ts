import { formatBytes } from '../lib/format';
import { checkRange, formatTime, parseTime } from '../lib/video-plan';
import { encode } from './canvas';
import type { VideoInfo } from './convert-video';
import { acceptFiles, describeError, element, find, saveBlob, toolRoot, UserFacingError } from './dom';

const root = toolRoot();
const status = find<HTMLElement>(root, '.status');
const player = find<HTMLVideoElement>(root, '#player');
const field = (id: string): HTMLInputElement => find(root, `#${id}`);
const button = (id: string): HTMLButtonElement => find(root, `#${id}`);
let file: File | null = null;
let info: VideoInfo | null = null;
let running: AbortController | null = null;

const attempt = async (task: () => Promise<string>): Promise<void> => {
  try {
    status.textContent = await task();
  } catch (error) {
    status.textContent = describeError(error);
  }
};
const baseName = (): string => file!.name.replace(/\.[^.]*$/, '');

async function open(next: File): Promise<string> {
  running?.abort();
  status.textContent = 'Opening…';
  const { readVideo } = await import('./convert-video');
  info = await readVideo(next);
  file = next;
  if (player.src) URL.revokeObjectURL(player.src);
  player.src = URL.createObjectURL(next);
  field('start').value = formatTime(0);
  field('end').value = formatTime(info.seconds);
  find<HTMLElement>(root, '#editor').hidden = false;
  return `${info.width} × ${info.height}, ${formatTime(info.seconds)}, ${formatBytes(next.size)}`;
}

async function save(): Promise<string> {
  const target = field('target').value === '' ? undefined : Number(field('target').value) * 1_000_000;
  if (target !== undefined && !(target >= 100_000)) throw new UserFacingError('Use a size of 0.1 MB or more.');
  // The end shown is rounded, so the untouched end means the very end.
  const end = field('end').value === formatTime(info!.seconds) ? info!.seconds : parseTime(field('end').value);
  const range = checkRange(parseTime(field('start').value), end, info!.seconds);
  running = new AbortController();
  button('save').disabled = true;
  button('stop').hidden = false;
  try {
    const { convertVideo } = await import('./convert-video');
    const blob = await convertVideo(info!, {
      ...range, isSilent: field('silent').checked,
      ...(field('side').value ? { maxSide: Number(field('side').value) } : {}), ...(target ? { targetBytes: target } : {}),
    }, (message) => { status.textContent = message; }, running.signal);
    const name = `${baseName()}-edited.mp4`;
    saveBlob(blob, name);
    return `Saved ${name}: ${formatBytes(blob.size)}, was ${formatBytes(file!.size)}.`;
  } finally {
    running = null;
    button('save').disabled = false;
    button('stop').hidden = true;
  }
}

async function saveFrame(): Promise<string> {
  if (player.videoWidth === 0) throw new UserFacingError('This browser cannot play this video, so it cannot save a frame.');
  player.pause();
  // A video that was only just opened has not painted anything yet. Seeking waits for the picture.
  await new Promise<void>((resolve) => {
    player.addEventListener('seeked', () => resolve(), { once: true });
    player.currentTime = Math.min(player.currentTime, Math.max(0, player.duration - 0.001));
  });
  const canvas = element('canvas', { width: player.videoWidth, height: player.videoHeight });
  canvas.getContext('2d')!.drawImage(player, 0, 0);
  const name = `${baseName()}-${formatTime(player.currentTime).replace(/:/g, '-')}.png`;
  saveBlob(await encode(canvas, 'image/png'), name);
  return `Saved ${name}.`;
}

acceptFiles(root, ([next]) => { if (next) void attempt(() => open(next)); });
button('mark-start').addEventListener('click', () => { field('start').value = formatTime(player.currentTime); });
button('mark-end').addEventListener('click', () => { field('end').value = formatTime(player.currentTime); });
button('frame').addEventListener('click', () => void attempt(saveFrame));
button('save').addEventListener('click', () => void attempt(save));
button('stop').addEventListener('click', () => running?.abort());
