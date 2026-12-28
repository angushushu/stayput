import { decodeDataUrl } from '../lib/format';
import { UserFacingError } from './dom';

/** iOS Safari silently returns a blank canvas above this many pixels. */
export const MAX_CANVAS_PIXELS = 16_777_216;

export interface Picture {
  source: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
}

/** SVG has to go through an <img>; everything else decodes faster as a bitmap. */
async function decodeSvg(file: File): Promise<Picture> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { source: image, width: image.naturalWidth || 1024, height: image.naturalHeight || 1024, close: () => URL.revokeObjectURL(url) };
}

export async function openPicture(file: File): Promise<Picture> {
  try {
    if (file.type === 'image/svg+xml') return await decodeSvg(file);
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch (cause) {
    throw new UserFacingError('This browser could not open the file as an image.', { cause });
  }
}

export const largestScale = ({ width, height }: Picture): number => Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));

export function draw(picture: Picture, scale: number, background: string | null = null): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new UserFacingError('This browser could not open a drawing surface. Try closing other tabs.');
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture.source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** JPEG has no transparency; without a background, clear areas turn black. */
export const backgroundFor = (type: string): string | null => (type === 'image/jpeg' ? '#fff' : null);

export async function encode(canvas: HTMLCanvasElement, type: string, quality = 0.92): Promise<Blob> {
  await new Promise((resolve) => setTimeout(resolve)); // Lets the page repaint between images.
  // Not toBlob: Chrome holds its JPEG work until the page is idle, up to a second each time.
  const encoded = decodeDataUrl(canvas.toDataURL(type, quality));
  if (!encoded) throw new UserFacingError('This image is too large for this browser.');
  if (encoded.type !== type) throw new UserFacingError('This browser cannot save WebP. Choose another format.');
  return new Blob([encoded.bytes], { type });
}

/** Reads a file's pixels, made smaller if a side is longer than `maxSide`. */
export async function readPixels(file: File, maxSide = Infinity, background: string | null = null): Promise<ImageData> {
  const picture = await openPicture(file);
  try {
    const scale = Math.min(largestScale(picture), maxSide / Math.max(picture.width, picture.height));
    const canvas = draw(picture, scale, background);
    return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    picture.close();
  }
}
