/** Builders for tiny, structurally valid image files used in tests. */
export const text = (value: string): Uint8Array => new TextEncoder().encode(value);

export const join = (...parts: ArrayLike<number>[]): Uint8Array =>
  Uint8Array.from(parts.flatMap((part) => Array.from(part)));

export const contains = (haystack: Uint8Array, needle: string): boolean =>
  Buffer.from(haystack).includes(Buffer.from(needle, 'latin1'));

interface Entry {
  tag: number;
  type: number;
  count: number;
  data: Uint8Array;
}

function numbers(values: number[], size: 2 | 4, little: boolean): Uint8Array {
  const out = new Uint8Array(values.length * size);
  const view = new DataView(out.buffer);
  values.forEach((value, i) =>
    size === 2 ? view.setUint16(i * 2, value, little) : view.setUint32(i * 4, value, little),
  );
  return out;
}

function ifd(entries: Entry[], start: number, little: boolean): Uint8Array {
  const headerSize = 2 + entries.length * 12 + 4;
  let overflow = new Uint8Array();
  const rows = entries.map(({ tag, type, count, data }) => {
    const value = new Uint8Array(4);
    if (data.length <= 4) value.set(data);
    else {
      value.set(numbers([start + headerSize + overflow.length], 4, little));
      overflow = new Uint8Array(join(overflow, data));
    }
    return join(numbers([tag, type], 2, little), numbers([count], 4, little), value);
  });
  return join(numbers([entries.length], 2, little), ...rows, [0, 0, 0, 0], overflow);
}

/** Camera "Acme Cam9", taken 2024:05:06, at 40.5 N, 73.75 W. */
export function sampleTiff({ little = true, orientation = 6 } = {}): Uint8Array {
  const ascii = (tag: number, value: string): Entry => {
    const data = text(`${value}\0`);
    return { tag, type: 2, count: data.length, data };
  };
  const rationals = (tag: number, values: number[]): Entry => ({
    tag, type: 5, count: values.length / 2, data: numbers(values, 4, little),
  });
  const long = (tag: number, value: number): Entry => ({
    tag, type: 4, count: 1, data: numbers([value], 4, little),
  });
  const main = (gpsOffset: number): Uint8Array =>
    ifd([
      ascii(0x010f, 'Acme'),
      ascii(0x0110, 'Acme Cam9'),
      { tag: 0x0112, type: 3, count: 1, data: numbers([orientation], 2, little) },
      ascii(0x0131, 'PhotoSoft'),
      ascii(0x0132, '2024:05:06 07:08:09'),
      long(0x8825, gpsOffset),
    ], 8, little);
  const gpsOffset = 8 + main(0).length;
  const gps = ifd([
    ascii(1, 'N'), rationals(2, [40, 1, 30, 1, 0, 1]),
    ascii(3, 'W'), rationals(4, [73, 1, 45, 1, 0, 1]),
  ], gpsOffset, little);
  return join(
    text(little ? 'II' : 'MM'), numbers([42], 2, little), numbers([8], 4, little), main(gpsOffset), gps,
  );
}

export const segment = (marker: number, payload: ArrayLike<number>): Uint8Array => {
  const length = payload.length + 2;
  return join([0xff, marker, length >> 8, length & 255], payload);
};

export const exifSegment = (tiff: Uint8Array): Uint8Array =>
  segment(0xe1, join(text('Exif\0\0'), tiff));

export const SCAN = [0x11, 0xff, 0x00, 0x22, 0xff, 0xd0, 0x33];

export const jpeg = (...segments: Uint8Array[]): Uint8Array =>
  join([0xff, 0xd8], ...segments, segment(0xda, [1, 2, 3]), SCAN, [0xff, 0xd9]);

export const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const pngChunk = (type: string, data: ArrayLike<number> = []): Uint8Array =>
  join(numbers([data.length], 4, false), text(type), data, [9, 9, 9, 9]);

export const png = (...chunks: Uint8Array[]): Uint8Array =>
  join(PNG_SIGNATURE, pngChunk('IHDR', new Uint8Array(13)), ...chunks, pngChunk('IDAT', [1, 2]), pngChunk('IEND'));

export const webpChunk = (type: string, data: ArrayLike<number>): Uint8Array =>
  join(text(type), numbers([data.length], 4, true), data, data.length % 2 ? [0] : []);

export const webp = (...chunks: Uint8Array[]): Uint8Array => {
  const body = join(text('WEBP'), ...chunks);
  return join(text('RIFF'), numbers([body.length], 4, true), body);
};
