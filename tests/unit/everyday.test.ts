import { describe, expect, test } from 'vitest';
import { compareTexts, isChangedRow } from '../../src/lib/compare';
import { addDays, addMonths, addWorkdays, calendarGap, daysBetween, parseDate, workdaysBetween } from '../../src/lib/dates';
import { extractPalette, paletteToCss, paletteToJson } from '../../src/lib/palette';
import { redact, restore } from '../../src/lib/redact';
import { fromShareLink, toShareLink } from '../../src/lib/share-link';
import { mergeShortCues, parseSubtitles, retime, splitLongCues, toSrt, toVtt } from '../../src/lib/subtitles';

describe('compareTexts', () => {
  test('marks the changed words and lines that were added or removed', () => {
    const rows = compareTexts('same\npay 30 days\ngone', 'same\npay 45 days\nmore\nand more');
    expect(rows.map(isChangedRow)).toEqual([false, true, true, true]);
    expect(rows[1]!.left).toContainEqual({ text: '30', isChanged: true });
    expect(rows[1]!.right).toContainEqual({ text: '45', isChanged: true });
    expect(rows[3]!.left).toBeNull();
  });
  test('finds no change in equal texts, or when told to ignore case', () => {
    expect(compareTexts('a\r\nb', 'a\nb').some(isChangedRow)).toBe(false);
    expect(compareTexts('Hello', 'hello', { ignoreCase: true }).some(isChangedRow)).toBe(false);
    expect(compareTexts('Hello', 'hello').some(isChangedRow)).toBe(true);
  });
  test('handles a line only on the right or only on the left', () => {
    expect(compareTexts('a', 'a\nb')[1]).toEqual({ left: null, right: [{ text: 'b', isChanged: true }] });
    expect(compareTexts('a\nb', 'a')[1]!.right).toBeNull();
  });
});

describe('redact', () => {
  test('replaces each kind and puts the same label on the same value', () => {
    const fake = ['sk', 'live', 'a1b2c3d4e5f6g7h8i9'].join('-');
    const text = `Mail sam@example.com or SAM at +1 (415) 555-0132. sam@example.com key ${fake} from 10.0.0.7, card 4111 1111 1111 1111. password = hunter2x!`;
    const { text: hidden, originals } = redact(text, { words: ['sam at'] });
    expect(hidden).toBe('Mail [EMAIL_1] or [NAME_1] [PHONE_1]. [EMAIL_1] key [KEY_1] from [IP_1], card [CARD_1]. password = [KEY_2]');
    expect(restore(hidden, originals)).toBe(text);
    expect(restore('Write to [EMAIL_1], not [EMAIL_9].', originals)).toBe('Write to sam@example.com, not [EMAIL_9].');
  });
  test('leaves dates, prices, versions and order numbers alone', () => {
    const text = 'On 2026-12-28 we paid $1,249.50 for order 1234567890123456, version 1.2.3.';
    expect(redact(text).text).toBe(text);
  });
  test('does not reuse a label that is already in the text', () => {
    expect(redact('[EMAIL_1] a@b.co').text).toBe('[EMAIL_1] [EMAIL_2]');
  });
  test('hides only the chosen kinds', () => expect(redact('a@b.co 10.0.0.7', { kinds: ['IP'] }).text).toBe('a@b.co [IP_1]'));
});

describe('dates', () => {
  const day = (date: Date): string => date.toISOString().slice(0, 10);
  test('adds days, months and workdays', () => {
    expect(day(addDays(parseDate('2026-12-28'), 100))).toBe('2027-04-07');
    expect(day(addMonths(parseDate('2027-01-31'), 1))).toBe('2027-02-28');
    expect(day(addMonths(parseDate('2027-01-15'), -2))).toBe('2026-11-15');
    expect(day(addWorkdays(parseDate('2027-01-01'), 1))).toBe('2027-01-04');
    expect(day(addWorkdays(parseDate('2027-01-04'), -1))).toBe('2027-01-01');
  });
  test('counts days and workdays both ways', () => {
    const [a, b] = [parseDate('2027-01-01'), parseDate('2027-02-01')];
    expect(daysBetween(a, b)).toBe(31);
    expect(workdaysBetween(a, b)).toBe(21);
    expect(workdaysBetween(b, a)).toBe(-21);
    expect(calendarGap(b, parseDate('2025-11-30'))).toEqual({ years: 1, months: 2, days: 2 });
  });
  test('rejects dates that do not exist', () => {
    expect(() => parseDate('2027-02-30')).toThrow(RangeError);
    expect(() => parseDate('')).toThrow(RangeError);
  });
});

describe('palette', () => {
  const pixels = (...groups: [number, number[]][]): Uint8ClampedArray => Uint8ClampedArray.from(groups.flatMap(([count, color]) => Array.from({ length: count }, () => color).flat()));
  test('finds the main colours, largest first', () => {
    const found = extractPalette(pixels([60, [255, 0, 0, 255]], [30, [0, 0, 255, 255]], [10, [255, 255, 255, 255]], [50, [0, 255, 0, 0]]), 3);
    expect(found.map(({ hex }) => hex)).toEqual(['#ff0000', '#0000ff', '#ffffff']);
    expect(found[0]!.share).toBeCloseTo(0.6);
    expect(paletteToCss(found)).toContain('--color-2: #0000ff;');
    expect(JSON.parse(paletteToJson(found))[0].rgb).toEqual([255, 0, 0]);
  });
  test('returns fewer colours for a plain picture and none for an empty one', () => {
    expect(extractPalette(pixels([20, [10, 20, 30, 255]]), 5)).toHaveLength(1);
    expect(extractPalette(pixels([20, [10, 20, 30, 0]]), 5)).toEqual([]);
  });
});

describe('share links', () => {
  test('carry any text and reject broken or empty links', () => {
    const link = toShareLink('https://example.com/send/#old', 'Wi-Fi: 你好 & 🎉?/+');
    expect(link).toMatch(/^https:\/\/example\.com\/send\/#t=[\w-]+$/);
    expect(fromShareLink(link)).toBe('Wi-Fi: 你好 & 🎉?/+');
    expect(fromShareLink('https://example.com/')).toBeNull();
    expect(fromShareLink('#t=%%%')).toBeNull();
    expect(() => toShareLink('x', 'a'.repeat(1300))).toThrow('100 characters');
  });
});

describe('subtitle files', () => {
  const srt = '\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\nHello\r\nthere\r\n\r\n2\r\n00:01:00,000 --> 00:01:04,000\r\nThis one is quite a bit longer than the others\r\n';
  test('reads SRT and VTT, and writes both', () => {
    const cues = parseSubtitles(srt);
    expect(cues[0]).toEqual({ start: 1, end: 2.5, text: 'Hello\nthere' });
    expect(parseSubtitles(toVtt(cues))).toEqual(cues);
    expect(parseSubtitles(toSrt(cues))).toEqual(cues);
    expect(parseSubtitles('WEBVTT\n\nintro\n01:02.5 --> 01:03.000 align:start\nHi')).toEqual([{ start: 62.5, end: 63, text: 'Hi' }]);
    expect(() => parseSubtitles('nothing here')).toThrow(SyntaxError);
  });
  test('moves and stretches, dropping what falls before the start', () => {
    const cues = parseSubtitles(srt);
    expect(retime(cues, -2)[0]).toMatchObject({ start: 0, end: 0.5 });
    expect(retime(cues, -3)).toHaveLength(1);
    expect(retime(cues, 1, 2)[1]).toMatchObject({ start: 121, end: 129 });
  });
  test('splits long subtitles and joins very short ones', () => {
    const parts = splitLongCues(parseSubtitles(srt), 25);
    expect(parts.map((cue) => cue.text)).toEqual(['Hello\nthere', 'This one is quite a bit', 'longer than the others']);
    expect(parts[1]!.end).toBe(parts[2]!.start);
    expect(splitLongCues([{ start: 0, end: 1, text: '一二三四五六' }], 3).map((cue) => cue.text)).toEqual(['一二三', '四五六']);
    const short = [{ start: 0, end: 0.4, text: 'Oh.' }, { start: 0.5, end: 2, text: 'Hi.' }, { start: 9, end: 10, text: 'Bye.' }];
    expect(mergeShortCues(short, 1).map((cue) => cue.text)).toEqual(['Oh. Hi.', 'Bye.']);
  });
});
