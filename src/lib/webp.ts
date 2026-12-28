import { ascii, concat, ImageFormatError, viewOf } from './bytes';
import type { StripResult } from './metadata';
import { planOrientation } from './tiff';

const RIFF_HEADER = 12;
const CHUNK_HEADER = 8;
const FLAG_EXIF = 0x08;
const FLAG_XMP = 0x04;
const NEEDED = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
const LABELS: Readonly<Record<string, string>> = { EXIF: 'EXIF', 'XMP ': 'XMP' };

interface Chunk {
  type: string;
  data: Uint8Array;
}

function readChunks(bytes: Uint8Array): { chunks: Chunk[]; end: number } {
  const view = viewOf(bytes);
  const end = bytes.length >= RIFF_HEADER ? 8 + view.getUint32(4, true) : Infinity;
  if (end > bytes.length) throw new ImageFormatError('This WebP is incomplete or damaged.');
  const chunks: Chunk[] = [];
  let offset = RIFF_HEADER;
  while (offset + CHUNK_HEADER <= end) {
    const size = view.getUint32(offset + 4, true);
    const start = offset + CHUNK_HEADER;
    if (start + size > end) throw new ImageFormatError('This WebP is incomplete or damaged.');
    chunks.push({ type: ascii(bytes, offset, 4), data: bytes.subarray(start, start + size) });
    offset = start + size + (size % 2);
  }
  return { chunks, end };
}

function encodeChunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const output = new Uint8Array(CHUNK_HEADER + data.length + (data.length % 2));
  output.set(new TextEncoder().encode(type));
  viewOf(output).setUint32(4, data.length, true);
  output.set(data, CHUNK_HEADER);
  return output;
}

function withFlags(data: Uint8Array, hasExif: boolean): Uint8Array {
  const cleared = (data[0] ?? 0) & ~(FLAG_EXIF | FLAG_XMP);
  return Uint8Array.from(data, (value, i) => (i === 0 ? cleared | (hasExif ? FLAG_EXIF : 0) : value));
}

/** Some encoders wrongly keep the JPEG "Exif" prefix in front of the TIFF block. */
function tiffOf(chunk: Chunk | undefined): Uint8Array | null {
  if (!chunk) return null;
  return ascii(chunk.data, 0, 6) === 'Exif\0\0' ? chunk.data.subarray(6) : chunk.data;
}

export function stripWebp(bytes: Uint8Array): StripResult {
  const { chunks, end } = readChunks(bytes);
  const plan = planOrientation(tiffOf(chunks.find(({ type }) => type === 'EXIF')));
  // Orientation is only valid in the extended format, which always has a VP8X header.
  const orientation = chunks.some(({ type }) => type === 'VP8X') ? plan.replacement : null;

  const body = concat([
    new TextEncoder().encode('WEBP'),
    ...chunks
      .filter(({ type }) => NEEDED.has(type))
      .map(({ type, data }) => encodeChunk(type, type === 'VP8X' ? withFlags(data, orientation !== null) : data)),
    ...(orientation ? [encodeChunk('EXIF', orientation)] : []),
  ]);
  const labels = chunks
    .filter(({ type }) => !NEEDED.has(type) && !(type === 'EXIF' && plan.isMinimal && orientation))
    .map(({ type }) => LABELS[type] ?? 'Embedded data');
  return {
    bytes: encodeChunk('RIFF', body),
    removed: [...new Set([...labels, ...(end < bytes.length ? ['Trailing data'] : [])])],
    summary: plan.summary,
  };
}
