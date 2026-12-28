/** Turns detector output into line boxes, and line boxes into model input. Follows Indra OCR (Apache 2.0). */
import { resize, type Gray } from './gray';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const STRIDE = 2;
const CORE_X_SHRINK = 0.15;
const MIN_AREA = 2;
const PAD_X = 0.3;
const PAD_Y = 0.2;
const LINE_HEIGHT = 32;
/** The recognizer also sees the text above and below, for context. */
const WINDOW = 3;
const MAX_LINE_WIDTH = 4096;

/** Groups touching text pixels, then averages the line height each pixel predicts. */
export function decodeBoxes(output: Float32Array, width: number, height: number): Box[] {
  const size = width * height;
  const seen = new Uint8Array(size);
  const isText = (i: number): boolean => output[i]! > 0;
  const boxes: Box[] = [];
  for (let seed = 0; seed < size; seed += 1) {
    if (seen[seed] || !isText(seed)) continue;
    seen[seed] = 1;
    const stack = [seed];
    let [count, top, bottom, left, right] = [0, 0, 0, width, 0];
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (Math.floor(i / width) + 0.5) * STRIDE;
      count += 1;
      top += y - output[size + i]!;
      bottom += y + output[size * 2 + i]!;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      const neighbours = [x > 0 ? i - 1 : -1, x + 1 < width ? i + 1 : -1, i - width, i + width];
      for (const next of neighbours) {
        if (next < 0 || next >= size || seen[next] || !isText(next)) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (count < MIN_AREA) continue;
    const [y0, y1] = [top / count, bottom / count];
    const grow = CORE_X_SHRINK * Math.max(1, y1 - y0);
    boxes.push({ x0: left * STRIDE - grow, y0, x1: right * STRIDE + grow, y1 });
  }
  return boxes;
}

/** Light text on a dark ground has its long tail of brightness on the bright side. */
function isDarkLine({ data, width, height }: Gray, box: Box): boolean {
  const histogram = new Uint32Array(256);
  let total = 0;
  for (let y = Math.max(0, Math.floor(box.y0)); y < Math.min(height, Math.floor(box.y1) + 1); y += 1) {
    for (let x = Math.max(0, Math.floor(box.x0)); x < Math.min(width, Math.floor(box.x1) + 1); x += 1) {
      histogram[data[y * width + x]!]! += 1;
      total += 1;
    }
  }
  const percentile = (share: number): number => {
    let sum = 0;
    return histogram.findIndex((count) => (sum += count) > share * (total - 1));
  };
  const [low, middle, high] = [percentile(0.02), percentile(0.5), percentile(0.98)];
  return total > 0 && high - middle > 2 * (middle - low) + 8;
}

export interface LineInput {
  ink: Float32Array;
  width: number;
}

export const LINE_INPUT_HEIGHT = LINE_HEIGHT * WINDOW;

export function cropLine(page: Gray, box: Box): LineInput {
  const lineHeight = Math.max(1, box.y1 - box.y0);
  const padY = ((WINDOW * (1 + 2 * PAD_Y) - 1) / 2) * lineHeight;
  const [x0, x1] = [Math.floor(box.x0 - PAD_X * lineHeight), Math.ceil(box.x1 + PAD_X * lineHeight)];
  const [y0, y1] = [Math.floor(box.y0 - padY), Math.ceil(box.y1 + padY)];
  const isDark = isDarkLine(page, box);
  const crop: Gray = { width: x1 - x0, height: y1 - y0, data: new Uint8Array((x1 - x0) * (y1 - y0)).fill(isDark ? 0 : 255) };
  const [from, to] = [Math.max(0, x0), Math.min(page.width, x1)];
  for (let y = Math.max(0, y0); y < Math.min(page.height, y1); y += 1) {
    crop.data.set(page.data.subarray(y * page.width + from, y * page.width + to), (y - y0) * crop.width + from - x0);
  }
  const width = Math.max(8, Math.min(MAX_LINE_WIDTH, Math.round((crop.width * LINE_INPUT_HEIGHT) / crop.height)));
  const { data } = resize(crop, width, LINE_INPUT_HEIGHT);
  return { ink: Float32Array.from(data, (value) => (isDark ? value / 255 : 1 - value / 255)), width };
}
