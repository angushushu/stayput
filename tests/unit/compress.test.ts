import { describe, expect, test, vi } from 'vitest';
import { compressToTarget, TargetUnreachableError } from '../../src/lib/compress';

/** Fake encoder: size grows with quality and pixel count, like a real one. */
const encoder = (fullSize: number) =>
  vi.fn(async (quality: number, scale: number) => ({
    size: Math.round(fullSize * quality * scale * scale), quality, scale,
  }));

describe('compressToTarget', () => {
  test('uses the best quality straight away when that already fits', async () => {
    const encode = encoder(1000);
    const result = await compressToTarget(encode, { targetBytes: 5000 });
    expect(result.quality).toBe(0.92);
    expect(encode).toHaveBeenCalledTimes(1);
  });

  test('lowers quality before touching dimensions, and lands close to the target', async () => {
    const result = await compressToTarget(encoder(200_000), { targetBytes: 100_000 });
    expect(result.scale).toBe(1);
    expect(result.output.size).toBeLessThanOrEqual(100_000);
    expect(result.output.size).toBeGreaterThan(95_000);
  });

  test('scales down when quality alone is not enough', async () => {
    const result = await compressToTarget(encoder(5_000_000), { targetBytes: 100_000 });
    expect(result.scale).toBeLessThan(1);
    expect(result.output.size).toBeLessThanOrEqual(100_000);
    expect(result.output.size).toBeGreaterThan(80_000);
  });

  test('never exceeds the initial scale it is given', async () => {
    const result = await compressToTarget(encoder(100), { targetBytes: 5000, maxScale: 0.5 });
    expect(result.scale).toBe(0.5);
  });

  test('fails clearly when the target cannot be reached', async () => {
    const stubborn = async () => ({ size: 10_000 });
    await expect(compressToTarget(stubborn, { targetBytes: 50 })).rejects.toThrow(TargetUnreachableError);
  });

  test.each([0, -1, NaN, Infinity])('rejects an invalid target of %s', async (targetBytes) => {
    await expect(compressToTarget(encoder(10), { targetBytes })).rejects.toThrow(RangeError);
  });
});
