/** Turns drawn letters into a font file. */
import { Font, Glyph, Path } from 'opentype.js';
import { strokeOutline, type Stroke } from './ink';

export const CHARACTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!?\'"-:;()&@#$%+=/'];
export type Letters = Readonly<Record<string, readonly Stroke[]>>;

/** The drawing area is square. Letters stand on BASELINE and capitals reach CAP_LINE. */
export const PAD_SIDE = 400;
export const BASELINE = 290;
export const CAP_LINE = 90;
export const MIDDLE_LINE = 165;
export const PEN_SIZE = 18;

const UNITS_PER_EM = 1000;
const CAP_HEIGHT = 700;
const SCALE = CAP_HEIGHT / (BASELINE - CAP_LINE);
const SIDE_SPACE = 45;
const SPACE_WIDTH = 320;

function drawGlyph(character: string, strokes: readonly Stroke[], index: number): Glyph {
  const outlines = strokes.map((stroke) => strokeOutline(stroke, PEN_SIZE)).filter((outline) => outline.length > 2);
  const xs = outlines.flat().map(([x]) => x);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const toX = (x: number): number => Math.round((x - left) * SCALE) + SIDE_SPACE;
  const toY = (y: number): number => Math.round((BASELINE - y) * SCALE);
  const path = new Path();
  for (const outline of outlines) {
    const middle = (i: number): [number, number] => {
      const [a, b] = [outline[i % outline.length]!, outline[(i + 1) % outline.length]!];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    const start = middle(outline.length - 1);
    path.moveTo(toX(start[0]), toY(start[1]));
    outline.forEach(([x, y], i) => {
      const end = middle(i);
      path.quadraticCurveTo(toX(x), toY(y), toX(end[0]), toY(end[1]));
    });
    path.close();
  }
  return new Glyph({
    name: `glyph${index}`, unicode: character.codePointAt(0)!, path,
    advanceWidth: Math.round((right - left) * SCALE) + SIDE_SPACE * 2,
  });
}

/** A letter that was not drawn borrows the other case, so words have no gaps. */
function strokesFor(letters: Letters, character: string): readonly Stroke[] {
  const swapped = character === character.toLowerCase() ? character.toUpperCase() : character.toLowerCase();
  return [character, swapped].map((key) => letters[key] ?? []).find((strokes) => strokes.length > 0) ?? [];
}

export function cleanFontName(name: string): string {
  return name.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 30) || 'My Handwriting';
}

export function buildFont(name: string, letters: Letters): ArrayBuffer {
  const drawn = CHARACTERS.map((character) => [character, strokesFor(letters, character)] as const).filter(([, strokes]) => strokes.length > 0);
  if (drawn.length === 0) throw new RangeError('Draw at least one letter first.');
  const box = new Path();
  box.moveTo(50, 0); box.lineTo(50, CAP_HEIGHT); box.lineTo(400, CAP_HEIGHT); box.lineTo(400, 0); box.close();
  const glyphs = [
    new Glyph({ name: '.notdef', unicode: 0, advanceWidth: 450, path: box }),
    new Glyph({ name: 'space', unicode: 32, advanceWidth: SPACE_WIDTH, path: new Path() }),
    ...drawn.map(([character, strokes], i) => drawGlyph(character, strokes, i)),
  ];
  return new Font({
    familyName: cleanFontName(name), styleName: 'Regular', unitsPerEm: UNITS_PER_EM,
    ascender: Math.round(BASELINE * SCALE), descender: -Math.round((PAD_SIDE - BASELINE) * SCALE), glyphs,
  }).toArrayBuffer();
}
