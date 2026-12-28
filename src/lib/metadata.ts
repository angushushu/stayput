import { ascii, ImageFormatError } from './bytes';
import { stripJpeg } from './jpeg';
import { stripPng } from './png';
import type { ExifSummary } from './tiff';
import { stripWebp } from './webp';

export interface StripResult {
  bytes: Uint8Array<ArrayBuffer>;
  /** Plain names of what was taken out, e.g. "EXIF". Empty when the file was already clean. */
  removed: string[];
  summary: ExifSummary;
}

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

/** Identifies the format from the file's own bytes, since names and extensions can be wrong. */
export function detectMime(bytes: Uint8Array): ImageMime | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (ascii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'image/webp';
  return null;
}

const STRIPPERS: Readonly<Record<ImageMime, (bytes: Uint8Array) => StripResult>> = {
  'image/jpeg': stripJpeg,
  'image/png': stripPng,
  'image/webp': stripWebp,
};

/** Removes metadata without re-encoding: the compressed picture data is copied as is. */
export function stripMetadata(bytes: Uint8Array): StripResult & { mime: ImageMime } {
  const mime = detectMime(bytes);
  if (!mime) throw new ImageFormatError('This file is not a JPEG, PNG or WebP image.');
  return { ...STRIPPERS[mime](bytes), mime };
}
