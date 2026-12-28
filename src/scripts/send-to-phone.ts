import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { fromShareLink, toShareLink } from '../lib/share-link';
import { copyText, describeError, element, find, toolRoot } from './dom';

const SCAN_SIDE = 640;
const SCAN_EVERY_MS = 150;
const root = toolRoot();
const input = find<HTMLTextAreaElement>(root, '#input');
const incoming = find<HTMLTextAreaElement>(root, '#incoming');
const status = find<HTMLElement>(root, '.status');
const code = find<HTMLImageElement>(root, '#code');
const scan = find<HTMLButtonElement>(root, '#scan');
const camera = find<HTMLVideoElement>(root, '#camera');
const copy = find<HTMLButtonElement>(root, '#copy');

function receive(text: string): void {
  incoming.value = text;
  find<HTMLElement>(root, '#received').hidden = false;
  copy.focus();
}

function receiveFromAddress(): void {
  const text = fromShareLink(location.hash);
  if (text === null) return;
  receive(text);
  history.replaceState(null, '', location.pathname); // Keeps the text out of the history.
}

async function showCode(): Promise<void> {
  const text = input.value;
  status.textContent = '';
  try {
    const svg = text.trim() ? await QRCode.toString(toShareLink(location.href, text), { type: 'svg', margin: 4, errorCorrectionLevel: 'L' }) : '';
    if (text !== input.value) return;
    if (code.src) URL.revokeObjectURL(code.src);
    if (svg) code.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    code.hidden = !svg;
    if (svg) status.textContent = 'Point your phone camera at the code.';
  } catch (error) {
    code.hidden = true;
    status.textContent = describeError(error);
  }
}

let stream: MediaStream | null = null;
function stopCamera(): void {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  camera.hidden = true;
  scan.textContent = 'Scan with camera';
}

function readFrame(canvas: HTMLCanvasElement): string | null {
  const scale = Math.min(1, SCAN_SIDE / Math.max(camera.videoWidth, camera.videoHeight, 1));
  canvas.width = Math.max(1, Math.round(camera.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(camera.videoHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(camera, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, width, height)?.data || null;
}

async function startCamera(): Promise<void> {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch (error) {
    console.warn(error);
    status.textContent = 'The camera is not available. Allow it in your browser and try again.';
    return;
  }
  camera.srcObject = stream;
  camera.hidden = false;
  scan.textContent = 'Stop camera';
  status.textContent = 'Hold the code up to the camera.';
  await camera.play();
  const canvas = element('canvas');
  const look = (): void => {
    if (!stream) return;
    const found = readFrame(canvas);
    if (found === null) return void setTimeout(look, SCAN_EVERY_MS);
    stopCamera();
    status.textContent = '';
    receive(fromShareLink(found) ?? found); // Any other code is shown as it is.
  };
  look();
}

input.addEventListener('input', () => void showCode());
scan.addEventListener('click', () => (stream ? stopCamera() : void startCamera()));
copy.addEventListener('click', () => void copyText(copy, incoming.value));
window.addEventListener('hashchange', receiveFromAddress);
receiveFromAddress();
void showCode();
