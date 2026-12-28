import { ascii, concat, ImageFormatError, viewOf } from './bytes';
import type { StripResult } from './metadata';
import { readTiff } from './tiff';

const SIGNATURE_LENGTH = 8;
const CHUNK_OVERHEAD = 12;

/** Chunks that affect how the image looks. Everything else is dropped. */
const NEEDED = new Set([
  'IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP',
  'mDCV', 'cLLI', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT',
]);

const LABELS: Readonly<Record<string, string>> = {
  tEXt: 'Text', zTXt: 'Text', iTXt: 'Text', tIME: 'Timestamp', eXIf: 'EXIF',
};

interface Chunk {
  type: string;
  bytes: Uint8Array;
}

function readChunks(bytes: Uint8Array): { chunks: Chunk[]; end: number } {
  const view = viewOf(bytes);
  const chunks: Chunk[] = [];
  let offset = SIGNATURE_LENGTH;
  while (offset + CHUNK_OVERHEAD <= bytes.length) {
    const end = offset + CHUNK_OVERHEAD + view.getUint32(offset);
    if (end > bytes.length) break;
    const type = ascii(bytes, offset + 4, 4);
    chunks.push({ type, bytes: bytes.subarray(offset, end) });
    if (type === 'IEND') return { chunks, end };
    offset = end;
  }
  throw new ImageFormatError('This PNG is incomplete or damaged.');
}

export function stripPng(bytes: Uint8Array): StripResult {
  const { chunks, end } = readChunks(bytes);
  const exif = chunks.find(({ type }) => type === 'eXIf');
  const labels = chunks.filter(({ type }) => !NEEDED.has(type)).map(({ type }) => LABELS[type] ?? 'Embedded data');
  return {
    bytes: concat([
      bytes.subarray(0, SIGNATURE_LENGTH),
      ...chunks.filter(({ type }) => NEEDED.has(type)).map((chunk) => chunk.bytes),
    ]),
    removed: [...new Set([...labels, ...(end < bytes.length ? ['Trailing data'] : [])])],
    summary: exif ? readTiff(exif.bytes.subarray(8, -4)) : {},
  };
}
