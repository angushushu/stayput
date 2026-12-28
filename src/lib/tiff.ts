/** Minimal reader for the TIFF block that holds EXIF data in JPEG, PNG and WebP. */
import { ascii, isSame, viewOf } from './bytes';

export interface ExifSummary {
  camera?: string;
  dateTaken?: string;
  software?: string;
  orientation?: number;
  gps?: { lat: number; lng: number };
}

const TAG = {
  make: 0x010f, model: 0x0110, orientation: 0x0112, software: 0x0131, dateTime: 0x0132,
  exifIfd: 0x8769, gpsIfd: 0x8825, dateTimeOriginal: 0x9003,
  latRef: 1, lat: 2, lngRef: 3, lng: 4,
} as const;

const ENTRY_SIZE = 12;
const TYPE_ASCII = 2;
const TYPE_SHORT = 3;
const TYPE_LONG = 4;
const TYPE_RATIONAL = 5;

interface Tiff {
  bytes: Uint8Array;
  view: DataView;
  little: boolean;
}

/** Maps tag to the offset of its 12-byte entry. */
type Directory = ReadonlyMap<number, number>;

function readDirectory({ view, little }: Tiff, offset: number): Directory {
  const count = view.getUint16(offset, little);
  const offsets = Array.from({ length: count }, (_, i) => offset + 2 + i * ENTRY_SIZE);
  return new Map(
    offsets
      .filter((entry) => entry + ENTRY_SIZE <= view.byteLength)
      .map((entry) => [view.getUint16(entry, little), entry]),
  );
}

function hasType(tiff: Tiff, entry: number | undefined, type: number): entry is number {
  return entry !== undefined && tiff.view.getUint16(entry + 2, tiff.little) === type;
}

function readText(tiff: Tiff, entry: number | undefined): string | undefined {
  if (!hasType(tiff, entry, TYPE_ASCII)) return undefined;
  const length = tiff.view.getUint32(entry + 4, tiff.little);
  const start = length <= 4 ? entry + 8 : tiff.view.getUint32(entry + 8, tiff.little);
  const value = ascii(tiff.bytes, start, Math.min(length, 200)).split('\0')[0]?.trim();
  return value || undefined;
}

function readShort(tiff: Tiff, entry: number | undefined): number | undefined {
  return hasType(tiff, entry, TYPE_SHORT) ? tiff.view.getUint16(entry + 8, tiff.little) : undefined;
}

function readSubDirectory(tiff: Tiff, entry: number | undefined): Directory {
  if (!hasType(tiff, entry, TYPE_LONG)) return new Map();
  return attempt(() => readDirectory(tiff, tiff.view.getUint32(entry + 8, tiff.little))) ?? new Map();
}

/** Reads a degrees / minutes / seconds coordinate as signed decimal degrees. */
function readCoordinate(tiff: Tiff, entry: number | undefined, ref: string | undefined): number | undefined {
  if (!hasType(tiff, entry, TYPE_RATIONAL) || !ref) return undefined;
  const start = tiff.view.getUint32(entry + 8, tiff.little);
  const degrees = [1, 60, 3600].reduce((total, divisor, i) => {
    const numerator = tiff.view.getUint32(start + i * 8, tiff.little);
    const denominator = tiff.view.getUint32(start + i * 8 + 4, tiff.little);
    return total + numerator / denominator / divisor;
  }, 0);
  if (!Number.isFinite(degrees)) return undefined;
  return ref === 'S' || ref === 'W' ? -degrees : degrees;
}

function readGps(tiff: Tiff, directory: Directory): ExifSummary['gps'] {
  const lat = readCoordinate(tiff, directory.get(TAG.lat), readText(tiff, directory.get(TAG.latRef)));
  const lng = readCoordinate(tiff, directory.get(TAG.lng), readText(tiff, directory.get(TAG.lngRef)));
  return lat === undefined || lng === undefined ? undefined : { lat, lng };
}

/** Damaged metadata is common and harmless here: a field we cannot read is simply not reported. */
function attempt<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}

function describeCamera(make?: string, model?: string): string | undefined {
  if (!make || !model) return model ?? make;
  return model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`;
}

export function readTiff(bytes: Uint8Array): ExifSummary {
  const order = ascii(bytes, 0, 2);
  if (order !== 'II' && order !== 'MM') return {};
  const tiff: Tiff = { bytes, view: viewOf(bytes), little: order === 'II' };
  const main = attempt(() => readDirectory(tiff, tiff.view.getUint32(4, tiff.little)));
  if (!main) return {};

  const exif = readSubDirectory(tiff, main.get(TAG.exifIfd));
  const gps = readSubDirectory(tiff, main.get(TAG.gpsIfd));
  const textAt = (entry: number | undefined) => attempt(() => readText(tiff, entry));
  const summary: ExifSummary = {
    camera: describeCamera(textAt(main.get(TAG.make)), textAt(main.get(TAG.model))),
    dateTaken: textAt(exif.get(TAG.dateTimeOriginal)) ?? textAt(main.get(TAG.dateTime)),
    software: textAt(main.get(TAG.software)),
    orientation: attempt(() => readShort(tiff, main.get(TAG.orientation))),
    gps: attempt(() => readGps(tiff, gps)),
  };
  return Object.fromEntries(Object.entries(summary).filter(([, value]) => value !== undefined));
}

/** A TIFF block with a single tag, so a rotated photo still displays the right way up. */
export function buildOrientationTiff(orientation: number): Uint8Array {
  return Uint8Array.from([
    0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
    0, 1,
    0x01, 0x12, 0, TYPE_SHORT, 0, 0, 0, 1, 0, orientation, 0, 0,
    0, 0, 0, 0,
  ]);
}

export interface OrientationPlan {
  summary: ExifSummary;
  /** Block to write back, or null when the image needs no rotation. */
  replacement: Uint8Array | null;
  /** True when the block already holds nothing but the orientation. */
  isMinimal: boolean;
}

export function planOrientation(tiff: Uint8Array | null): OrientationPlan {
  if (!tiff) return { summary: {}, replacement: null, isMinimal: true };
  const summary = readTiff(tiff);
  const { orientation = 1 } = summary;
  const replacement = orientation >= 2 && orientation <= 8 ? buildOrientationTiff(orientation) : null;
  return { summary, replacement, isMinimal: replacement !== null && isSame(tiff, replacement) };
}
