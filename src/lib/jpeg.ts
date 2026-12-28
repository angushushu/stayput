import { ascii, concat, ImageFormatError } from './bytes';
import type { StripResult } from './metadata';
import { planOrientation } from './tiff';

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const COMMENT = 0xfe;
const APP0 = 0xe0;
const APP15 = 0xef;
const EXIF_HEADER = 'Exif\0\0';

interface Segment {
  marker: number;
  bytes: Uint8Array;
}

/** Offset of the next real marker; skips stuffed bytes (FF00) and restart markers inside scan data. */
function findScanEnd(bytes: Uint8Array, start: number): number {
  for (let i = start; i + 1 < bytes.length; i += 1) {
    const next = bytes[i + 1]!;
    if (bytes[i] === 0xff && next !== 0 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return i;
  }
  throw new ImageFormatError('This JPEG is incomplete: the end of the image is missing.');
}

function readSegments(bytes: Uint8Array): { segments: Segment[]; end: number } {
  const segments: Segment[] = [];
  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) throw new ImageFormatError('This JPEG is damaged.');
    const marker = bytes[offset + 1]!;
    if (marker === 0xff) {
      offset += 1; // Padding between segments is allowed.
      continue;
    }
    if (marker === EOI) return { segments, end: offset + 2 };
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    const segmentEnd = offset + 2 + length;
    if (length < 2 || segmentEnd > bytes.length) throw new ImageFormatError('This JPEG is damaged.');
    const end = marker === SOS ? findScanEnd(bytes, segmentEnd) : segmentEnd;
    segments.push({ marker, bytes: bytes.subarray(offset, end) });
    offset = end;
  }
  throw new ImageFormatError('This JPEG is incomplete: the end of the image is missing.');
}

const hasHeader = (segment: Segment, header: string): boolean =>
  ascii(segment.bytes, 4, header.length) === header;

/** Names the metadata a segment holds, or returns null when the image needs the segment. */
function classify(segment: Segment): string | null {
  const { marker } = segment;
  if (marker === COMMENT) return 'Comment';
  if (marker < APP0 || marker > APP15) return null;
  if (hasHeader(segment, EXIF_HEADER)) return 'EXIF';
  if (hasHeader(segment, 'http://ns.adobe.com/')) return 'XMP';
  if (marker === 0xed) return 'IPTC';
  const isNeeded =
    (marker === APP0 && hasHeader(segment, 'JFIF\0')) ||
    (marker === 0xe2 && hasHeader(segment, 'ICC_PROFILE\0')) ||
    (marker === 0xee && hasHeader(segment, 'Adobe'));
  return isNeeded ? null : 'Embedded data';
}

function exifSegment(tiff: Uint8Array): Uint8Array {
  const length = 2 + EXIF_HEADER.length + tiff.length;
  const header = Uint8Array.from([0xff, 0xe1, length >> 8, length & 0xff]);
  return concat([header, new TextEncoder().encode(EXIF_HEADER), tiff]);
}

export function stripJpeg(bytes: Uint8Array): StripResult {
  const { segments, end } = readSegments(bytes);
  const labelled = segments.map((segment) => ({ segment, label: classify(segment) }));
  const exif = labelled.find(({ label }) => label === 'EXIF')?.segment.bytes.subarray(4 + EXIF_HEADER.length);
  const plan = planOrientation(exif ?? null);

  const kept = labelled.filter(({ label }) => label === null).map(({ segment }) => segment);
  // JFIF must stay first when present, so orientation goes right after it.
  const insertAt = kept[0]?.marker === APP0 ? 1 : 0;
  const keptBytes = kept.map((segment) => segment.bytes);
  const orientation = plan.replacement ? [exifSegment(plan.replacement)] : [];

  const labels = labelled
    .map(({ label }) => label)
    .filter((label): label is string => label !== null && !(label === 'EXIF' && plan.isMinimal));
  return {
    bytes: concat([
      Uint8Array.from([0xff, SOI]),
      ...keptBytes.slice(0, insertAt), ...orientation, ...keptBytes.slice(insertAt),
      Uint8Array.from([0xff, EOI]),
    ]),
    removed: [...new Set([...labels, ...(end < bytes.length ? ['Trailing data'] : [])])],
    summary: plan.summary,
  };
}
