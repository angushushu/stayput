import { degrees, PDFDocument } from 'pdf-lib';
import { describe, expect, test, vi } from 'vitest';
import { cropInk, strokesToPath } from '../../src/lib/ink';
import { addMarks, pageFrame, type Mark } from '../../src/lib/pdf-marks';

const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (char) => char.charCodeAt(0));

describe('ink', () => {
  test('turns strokes into closed shapes that start at the corner', () => {
    const drawing = cropInk([[[50, 50, 0.5], [80, 60, 0.5], [120, 50, 0.5]], [[60, 90, 0.8], [100, 90, 0.9]]], 6)!;
    expect(drawing.path.match(/M/g)).toHaveLength(2);
    expect(drawing.path.endsWith('Z')).toBe(true);
    expect(drawing.width).toBeGreaterThan(60);
    expect(drawing.width).toBeLessThan(90);
  });
  test('gives nothing for an empty pad and a dot for a single tap', () => {
    expect(cropInk([], 6)).toBeNull();
    expect(strokesToPath([[[10, 10, 0.5]]], 6)).toMatch(/^M .* Z$/);
  });
});

describe('pageFrame', () => {
  test.each([[0, 10, 220], [90, 10, 20], [180, 110, 20], [270, 110, 220]])('finds the top left corner when turned by %i', async (turn, x, y) => {
    const page = (await PDFDocument.create()).addPage([100, 200]);
    page.setCropBox(10, 20, 100, 200);
    page.setRotation(degrees(turn));
    const frame = pageFrame(page);
    expect(frame.toPdf(0, 0)).toEqual({ x, y });
    expect([frame.width, frame.height]).toEqual(turn % 180 === 0 ? [100, 200] : [200, 100]);
  });
});

describe('addMarks', () => {
  test('writes every kind of mark, and paints text the font lacks', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([200, 200]);
    const box = { x: 0.1, y: 0.1, width: 0.2, height: 0.1 };
    const text = { page: 0, box, kind: 'text', size: 12, color: '#112233' } as const;
    const marks: Mark[] = [
      { page: 0, box, kind: 'highlight' }, { page: 0, box, kind: 'image', png: PIXEL },
      { page: 0, box, kind: 'ink', color: '#ff0000', drawing: { path: 'M 0 0 L 10 0 L 10 10 Z', width: 10, height: 10 } },
      { ...text, text: 'Hello' }, { ...text, text: '你好' },
    ];
    const paint = vi.fn(async () => ({ png: PIXEL, width: 24, height: 15 }));
    await addMarks(pdf, marks, paint);
    expect(paint).toHaveBeenCalledExactlyOnceWith('你好', 12, '#112233');
    expect((await PDFDocument.load(await pdf.save())).getPageCount()).toBe(1);
  });
});
