import { expect, test } from 'vitest';
import { decodeDataUrl, formatBytes, outputName, parseTargetKb } from '../../src/lib/format';

test('formats byte counts for people', () => {
  expect(formatBytes(999)).toBe('999 B');
  expect(formatBytes(99_990)).toBe('99.9 KB');
  expect(formatBytes(2_345_678)).toBe('2.3 MB');
});

test('builds output names, swapping the extension', () => {
  expect(outputName('IMG.01.jpeg', 'small', 'image/webp')).toBe('IMG.01-small.webp');
  expect(outputName('noext', 'clean', 'image/jpeg')).toBe('noext-clean.jpg');
  expect(outputName('.png', 'clean', 'image/png')).toBe('image-clean.png');
});

test('accepts only sensible target sizes', () => {
  expect(parseTargetKb('100')).toBe(100_000);
  expect(parseTargetKb(' 20.5 ')).toBe(20_500);
  for (const bad of ['', 'abc', '0', '4', '-3', '20001', '1e3x']) expect(parseTargetKb(bad)).toBeNull();
});

test('decodes a data URL, and rejects the empty one browsers return on failure', () => {
  expect(decodeDataUrl('data:image/jpeg;base64,AQL/')).toEqual({ type: 'image/jpeg', bytes: Uint8Array.from([1, 2, 255]) });
  expect(decodeDataUrl('data:,')).toBeNull();
});
