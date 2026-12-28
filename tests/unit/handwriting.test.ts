import { parse } from 'opentype.js';
import { describe, expect, test } from 'vitest';
import { buildFont, cleanFontName } from '../../src/lib/handwriting';

/** A tall stroke from the capital line to the baseline. */
const POST = [[[200, 90, 0.5], [200, 150, 0.5], [200, 220, 0.5], [200, 290, 0.5]]] as const;

describe('buildFont', () => {
  test('makes a font other programs can read, standing on the baseline', () => {
    const font = parse(buildFont('Dana: Notes', { I: POST }));
    expect(font.getEnglishName('fontFamily')).toBe('Dana Notes');
    const box = font.charToGlyph('I').getBoundingBox();
    expect(box.y1).toBeGreaterThan(-60);
    expect(box.y1).toBeLessThan(20);
    expect(box.y2).toBeGreaterThan(650);
    expect(font.charToGlyph('I').advanceWidth).toBeGreaterThan(90);
    expect(font.charToGlyph(' ').advanceWidth).toBe(320);
  });
  test('borrows the other case, and leaves out what was not drawn', () => {
    const font = parse(buildFont('x', { I: POST }));
    expect(font.charToGlyphIndex('i')).toBeGreaterThan(0);
    expect(font.charToGlyphIndex('b')).toBe(0);
  });
  test('needs at least one letter and a usable name', () => {
    expect(() => buildFont('x', {})).toThrow(RangeError);
    expect(cleanFontName(' <!> ')).toBe('My Handwriting');
  });
});
