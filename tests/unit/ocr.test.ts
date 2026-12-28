import { readFileSync } from 'node:fs';
import * as ort from 'onnxruntime-web/wasm';
import sharp from 'sharp';
import { beforeAll, describe, expect, test } from 'vitest';
import vocabulary from '../../src/assets/ocr/vocab.json';
import { grayFromRgba, resize, rotateClockwise, type Gray } from '../../src/lib/ocr/gray';
import { layoutText, type TextLine } from '../../src/lib/ocr/layout';
import { decodeLine, findBoxes, planesFromRgba, readPage as readWithPaddle } from '../../src/lib/ocr/paddle';
import { createOcrModels } from '../../src/lib/ocr/models';
import { readPage, type OcrModels } from '../../src/lib/ocr/read-page';

describe('gray images', () => {
  const image: Gray = { data: Uint8Array.from([1, 2, 3, 4, 5, 6]), width: 3, height: 2 };
  test('rotates by quarter turns', () => {
    expect(rotateClockwise(image, 1)).toEqual({ data: Uint8Array.from([4, 1, 5, 2, 6, 3]), width: 2, height: 3 });
    expect(rotateClockwise(rotateClockwise(image, 1), 3)).toEqual(image);
  });
  test('averages when shrinking and blends when growing', () => {
    expect([...resize({ data: Uint8Array.from([0, 100, 200, 100]), width: 4, height: 1 }, 2, 1).data]).toEqual([50, 150]);
    expect([...resize({ data: Uint8Array.from([0, 100]), width: 2, height: 1 }, 4, 1).data]).toEqual([0, 25, 75, 100]);
  });
  test('treats transparent pixels as paper', () => {
    expect([...grayFromRgba(new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]), 2, 1).data]).toEqual([255, 0]);
  });
});

describe('layoutText', () => {
  const line = (text: string, x0: number, y0: number, width: number): TextLine => ({ text, x0, y0, x1: x0 + width, y1: y0 + 10 });
  test('keeps an item and its price on one row', () => {
    const receipt = [0, 1, 2, 3, 4].flatMap((i) => [line(`${i}.00`, 280, i * 14, 20), line(`item ${i}`, 0, i * 14 + 1, 60)]);
    expect(layoutText(receipt).split('\n')[0]).toBe('item 0  0.00');
  });
  test('reads real columns one after the other, below a shared heading', () => {
    const page = [line('Heading', 0, 0, 210), ...[0, 1, 2, 3].flatMap((i) => [line(`R${i}`, 110, 40 + i * 12, 100), line(`L${i}`, 0, 40 + i * 12, 95)])];
    expect(layoutText(page).replace(/\s+/g, ' ')).toBe('Heading L0 L1 L2 L3 R0 R1 R2 R3');
  });
  test('returns nothing for an empty page', () => expect(layoutText([])).toBe(''));
});

describe('readPage with the real models', () => {
  let models: OcrModels;
  beforeAll(async () => {
    const load = (name: string) => readFileSync(`src/assets/ocr/${name}.onnx`);
    ort.env.wasm.numThreads = 1;
    models = await createOcrModels(ort, { det: load('det'), rec: load('rec'), orient: load('orient') }, vocabulary);
  });

  const render = async (background: string, color: string): Promise<Gray> => {
    const rows = ['Invoice number 48213', 'Total due: $1,249.50', 'Payment is due within 30 days', 'Thank you for your business'];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="420"><rect width="900" height="420" fill="${background}"/>
      ${rows.map((row, i) => `<text x="50" y="${90 + i * 80}" font-family="Arial, sans-serif" font-size="38" fill="${color}">${row}</text>`).join('')}</svg>`;
    const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return grayFromRgba(new Uint8ClampedArray(data), info.width, info.height);
  };
  const expected = 'Invoice number 48213 Total due: $1,249.50 Payment is due within 30 days Thank you for your business';
  const flat = (text: string) => text.replace(/\s+/g, ' ');

  test('reads printed text', async () => expect(flat(await readPage(await render('white', 'black'), models))).toBe(expected), 30_000);
  test('reads light text on a dark ground', async () => expect(flat(await readPage(await render('#123', 'white'), models))).toBe(expected), 30_000);
  test.each([1, 2, 3])('turns a page upright after %s quarter turns', async (turns) => {
    expect(flat(await readPage(rotateClockwise(await render('white', 'black'), turns), models))).toBe(expected);
  }, 30_000);
  test('finds nothing on a blank page', async () => {
    expect(await readPage({ data: new Uint8Array(40_000).fill(255), width: 200, height: 200 }, models)).toBe('');
  }, 30_000);
});

describe('PP-OCR steps', () => {
  /** A 200 by 100 map with one bar of text, 80 pixels long and 4 thick. */
  const bar = (tilt: number): Float32Array => Float32Array.from({ length: 200 * 100 }, (_, i) => {
    const [x, y] = [(i % 200) - 100, Math.floor(i / 200) - 50];
    const [along, across] = [x * Math.cos(tilt) + y * Math.sin(tilt), y * Math.cos(tilt) - x * Math.sin(tilt)];
    return Math.abs(along) < 40 && Math.abs(across) < 2 ? 0.9 : 0;
  });

  test('finds a line, grows its box and measures its tilt', () => {
    const [box, ...others] = findBoxes(bar(0), 200, 100);
    expect(others).toEqual([]);
    expect(box!.x0).toBeLessThan(60);
    expect(box!.y1 - box!.y0).toBeGreaterThan(4);
    expect(box!.tilt).toBeCloseTo(0, 2);
    expect(findBoxes(bar(0.2), 200, 100)[0]!.tilt).toBeCloseTo(0.2, 1);
  });

  test('ignores faint marks and specks', () => {
    expect(findBoxes(bar(0).map((value) => value / 3), 200, 100)).toEqual([]);
    expect(findBoxes(Float32Array.of(0.9, 0, 0, 0), 2, 2)).toEqual([]);
  });

  test('drops repeats and blanks, and reads the last class as a space', () => {
    const steps = [1, 1, 0, 1, 3, 2]; // Classes: blank, a, b, space.
    const chances = Float32Array.from(steps.flatMap((best) => [0, 1, 2, 3].map((k) => (k === best ? 0.9 : 0.03))));
    const { text, confidence } = decodeLine(chances, ['a', 'b']);
    expect(text).toBe('aa b');
    expect(confidence).toBeCloseTo(0.9, 5);
    expect(decodeLine(new Float32Array(4).fill(0), ['a', 'b'])).toEqual({ text: '', confidence: 0 });
  });

  test('turns a sideways page, straightens a tilted one and reads each line', async () => {
    const shapes: number[][] = [];
    const run = async (turns: number, tilt: number): Promise<string> => readWithPaddle(
      planesFromRgba(new Uint8ClampedArray(960 * 640 * 4).fill(200), 960, 640), {
        characters: ['h', 'i'],
        orient: async () => Float32Array.from([0, 1, 2, 3], (k) => (k === turns ? 1 : 0)),
        detect: async (_, width, height) => {
          shapes.push([width, height]);
          const map = new Float32Array(width * height);
          for (let i = 0; i < map.length; i += 1) {
            const [x, y] = [(i % width) - width / 2, Math.floor(i / width) - height / 2];
            const angle = shapes.length === 1 ? tilt : 0;
            if (Math.abs(x) < 200 && Math.abs(y - x * angle) < 6) map[i] = 0.9;
          }
          return map;
        },
        recognize: async () => Float32Array.of(0, 1, 0, 0, 0, 0, 1, 0),
      });
    expect(await run(1, 0)).toBe('hi');
    expect(shapes).toEqual([[640, 960]]);
    shapes.length = 0;
    expect(await run(0, 0.1)).toBe('hi');
    expect(shapes).toHaveLength(2);
  });
});
