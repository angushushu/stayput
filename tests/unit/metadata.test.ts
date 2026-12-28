import { describe, expect, test } from 'vitest';
import { ImageFormatError } from '../../src/lib/bytes';
import { stripMetadata } from '../../src/lib/metadata';
import { buildOrientationTiff, readTiff } from '../../src/lib/tiff';
import {
  contains, exifSegment, join, jpeg, png, PNG_SIGNATURE, pngChunk, sampleTiff, SCAN, segment, text, webp, webpChunk,
} from '../helpers';

describe('readTiff', () => {
  test.each([true, false])('reads camera, date, software and GPS (little endian: %s)', (little) => {
    expect(readTiff(sampleTiff({ little }))).toEqual({
      camera: 'Acme Cam9', dateTaken: '2024:05:06 07:08:09', software: 'PhotoSoft',
      orientation: 6, gps: { lat: 40.5, lng: -73.75 },
    });
  });

  test('returns an empty summary for garbage or truncated data', () => {
    expect(readTiff(text('not a tiff file'))).toEqual({});
    expect(readTiff(new Uint8Array())).toEqual({});
    for (let length = 0; length < sampleTiff().length; length += 1) {
      expect(() => readTiff(sampleTiff().subarray(0, length))).not.toThrow();
    }
  });

  test('round-trips an orientation-only block', () => {
    expect(readTiff(buildOrientationTiff(8))).toEqual({ orientation: 8 });
  });
});

describe('stripMetadata: JPEG', () => {
  const icc = segment(0xe2, text('ICC_PROFILE\0data'));

  test('removes EXIF, XMP, IPTC, comments and vendor blocks', () => {
    const result = stripMetadata(jpeg(
      exifSegment(sampleTiff({ orientation: 1 })),
      segment(0xe1, text('http://ns.adobe.com/xap/1.0/\0secret')),
      segment(0xed, text('Photoshop 3.0\0byline')),
      segment(0xe2, text('MPF\0preview')),
      segment(0xfe, text('my comment')),
    ));
    expect(result.bytes).toEqual(jpeg());
    expect(result.removed).toEqual(['EXIF', 'XMP', 'IPTC', 'Embedded data', 'Comment']);
    expect(result.summary.gps).toEqual({ lat: 40.5, lng: -73.75 });
  });

  test('keeps the colour profile and the compressed image data untouched', () => {
    const jfif = segment(0xe0, text('JFIF\0'));
    const input = jpeg(jfif, icc);
    const result = stripMetadata(input);
    expect(result.bytes).toEqual(input);
    expect(result.removed).toEqual([]);
    expect(contains(result.bytes, String.fromCharCode(...SCAN))).toBe(true);
  });

  test('keeps only orientation when the photo is rotated', () => {
    const { bytes } = stripMetadata(jpeg(exifSegment(sampleTiff({ orientation: 6 }))));
    expect(contains(bytes, 'Acme')).toBe(false);
    expect(stripMetadata(bytes).summary).toEqual({ orientation: 6 });
  });

  test('is idempotent: a cleaned file reports nothing left to remove', () => {
    const { bytes } = stripMetadata(jpeg(exifSegment(sampleTiff())));
    const second = stripMetadata(bytes);
    expect(second.removed).toEqual([]);
    expect(second.bytes).toEqual(bytes);
  });

  test('drops data appended after the end of the image', () => {
    const result = stripMetadata(join(jpeg(), text('hidden motion video')));
    expect(result.bytes).toEqual(jpeg());
    expect(result.removed).toEqual(['Trailing data']);
  });

  test('strips metadata placed between progressive scans', () => {
    const scan = join(segment(0xda, [1]), SCAN);
    const result = stripMetadata(join([0xff, 0xd8], scan, segment(0xfe, text('late')), scan, [0xff, 0xd9]));
    expect(contains(result.bytes, 'late')).toBe(false);
    expect(result.bytes).toEqual(join([0xff, 0xd8], scan, scan, [0xff, 0xd9]));
  });

  test('rejects truncated and malformed files', () => {
    expect(() => stripMetadata(jpeg().subarray(0, 6))).toThrow(ImageFormatError);
    expect(() => stripMetadata(jpeg().subarray(0, -2))).toThrow(ImageFormatError);
    expect(() => stripMetadata(join([0xff, 0xd8, 0xff, 0xe1, 0, 0], text('xxxx')))).toThrow(ImageFormatError);
    expect(() => stripMetadata(join([0xff, 0xd8, 0xff], text('zz'), [1, 2]))).toThrow(ImageFormatError);
  });
});

describe('stripMetadata: PNG', () => {
  test('removes text, time, EXIF and unknown chunks but keeps colour and animation', () => {
    const keep = [pngChunk('iCCP', [1]), pngChunk('acTL', [2])];
    const result = stripMetadata(png(
      ...keep, pngChunk('tEXt', text('Author\0Me')), pngChunk('tIME', [1]),
      pngChunk('eXIf', sampleTiff()), pngChunk('prVt', [3]),
    ));
    expect(result.bytes).toEqual(png(...keep));
    expect(result.removed).toEqual(['Text', 'Timestamp', 'EXIF', 'Embedded data']);
    expect(result.summary.camera).toBe('Acme Cam9');
  });

  test('drops trailing data and rejects truncated files', () => {
    expect(stripMetadata(join(png(), text('extra'))).removed).toEqual(['Trailing data']);
    expect(() => stripMetadata(png().subarray(0, -6))).toThrow(ImageFormatError);
    expect(() => stripMetadata(Uint8Array.from(PNG_SIGNATURE))).toThrow(ImageFormatError);
  });
});

describe('stripMetadata: WebP', () => {
  const vp8x = (flags: number) => webpChunk('VP8X', [flags, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const image = webpChunk('VP8 ', [1, 2, 3]);

  test('removes EXIF and XMP, and fixes the header flags and size', () => {
    const result = stripMetadata(webp(
      vp8x(0x3c), image, webpChunk('EXIF', sampleTiff({ orientation: 1 })), webpChunk('XMP ', text('abc')),
    ));
    expect(result.bytes).toEqual(webp(vp8x(0x30), image));
    expect(result.removed).toEqual(['EXIF', 'XMP']);
  });

  test('keeps only orientation when the image is rotated', () => {
    const exif = join(text('Exif\0\0'), sampleTiff({ orientation: 3 }));
    const { bytes } = stripMetadata(webp(vp8x(0x08), image, webpChunk('EXIF', exif)));
    expect(bytes).toEqual(webp(vp8x(0x08), image, webpChunk('EXIF', buildOrientationTiff(3))));
    expect(stripMetadata(bytes).removed).toEqual([]);
  });

  test('drops unknown chunks and rejects truncated files', () => {
    expect(stripMetadata(webp(image, webpChunk('JUNK', [1, 2]))).removed).toEqual(['Embedded data']);
    expect(() => stripMetadata(webp(image).subarray(0, -2))).toThrow(ImageFormatError);
  });
});

test('rejects unsupported formats with a helpful message', () => {
  expect(() => stripMetadata(text('GIF89a........'))).toThrow(/JPEG, PNG or WebP/);
});
