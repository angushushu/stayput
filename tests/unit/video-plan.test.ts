import { describe, expect, test } from 'vitest';
import { checkRange, formatTime, parseTime, planForSize, sizeFor } from '../../src/lib/video-plan';

const clip = { seconds: 60, width: 1920, height: 1080, frameRate: 30, hasAudio: true };

describe('planForSize', () => {
  test('stays under the target and shrinks the picture when bits are scarce', () => {
    const roomy = planForSize(clip, 50_000_000);
    expect(roomy).toMatchObject({ side: 1080, audioBitrate: 128_000 });
    const tight = planForSize(clip, 8_000_000);
    expect(tight.side).toBe(540);
    expect(((tight.videoBitrate + tight.audioBitrate) * 60) / 8).toBeLessThan(8_000_000);
  });
  test('keeps to the chosen size, tall videos included, and skips missing sound', () => {
    expect(planForSize({ ...clip, width: 1080, height: 1920 }, 50_000_000, 480).side).toBe(480);
    expect(planForSize({ ...clip, hasAudio: false }, 50_000_000).audioBitrate).toBe(0);
    expect(planForSize({ ...clip, width: 320, height: 200 }, 1_500_000).side).toBe(200);
  });
  test('says what would work when the target is impossible', () => {
    expect(() => planForSize({ ...clip, seconds: 3600 }, 8_000_000)).toThrow(/Aim for [\d.]+ MB/);
  });
});

test('sizeFor gives even sides and never enlarges', () => {
  expect(sizeFor(1920, 1080, 480)).toEqual({ width: 854, height: 480 });
  expect(sizeFor(641, 361, 720)).toEqual({ width: 642, height: 362 });
});

test('reads and writes times', () => {
  expect(['75', '1:15', '1:02:03.5'].map(parseTime)).toEqual([75, 75, 3723.5]);
  expect([0, 75, 9.96, 3723.5].map(formatTime)).toEqual(['0:00', '1:15', '0:10', '1:02:03.5']);
  expect(() => parseTime('1m')).toThrow(SyntaxError);
  expect(checkRange(1, 99, 10)).toEqual({ start: 1, end: 10 });
  expect(() => checkRange(5, 4, 10)).toThrow(RangeError);
});
