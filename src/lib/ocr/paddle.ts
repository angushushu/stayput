/** Page to text with the PP-OCRv6 models: turn upright, find lines, read lines. */
import { resize, rotateClockwise, type Gray } from './gray';
import { layoutText, type Box, type TextLine } from './layout';

/** Blue, green and red, the channel order the models were trained with. */
export type Planes = readonly [Gray, Gray, Gray];

export interface PaddleModels {
  /** Chance that the page has been turned by 0, 90, 180 or 270 degrees. */
  orient(input: Float32Array, side: number): Promise<Float32Array>;
  /** Chance of text for every pixel. */
  detect(input: Float32Array, width: number, height: number): Promise<Float32Array>;
  /** Chance of every character at every step, step after step. */
  recognize(input: Float32Array, width: number, height: number): Promise<Float32Array>;
  characters: readonly string[];
}

const MEAN = [0.485, 0.456, 0.406];
const DEVIATION = [0.229, 0.224, 0.225];
const ORIENT_SHORT = 256;
const ORIENT_SIDE = 224;
const ORIENT_SURE = 0.8;
const DETECT_MIN = 960;
const DETECT_MAX = 1600;
const DETECT_STEP = 32;
const TEXT_PIXEL = 0.2;
const TEXT_BOX = 0.45;
const GROW = 1.4;
const MIN_SIDE = 3;
const LINE_HEIGHT = 48;
const LINE_MIN_WIDTH = 320;
const LINE_MAX_WIDTH = 3200;
const MIN_CONFIDENCE = 0.5;
/** Tilted pages are straightened. Smaller tilts do no harm, larger ones are usually not text lines. */
const MIN_TILT = 0.012;
const MAX_TILT = 0.6;
/** How much longer than thick a group of pixels must be before its direction means anything. */
const MIN_ELONGATION = 40;

export function planesFromRgba(rgba: Uint8ClampedArray, width: number, height: number): Planes {
  const plane = (channel: number): Gray => {
    const data = new Uint8Array(width * height);
    for (let i = 0; i < data.length; i += 1) {
      const alpha = rgba[i * 4 + 3]! / 255; // Transparent areas count as white paper.
      data[i] = Math.round(rgba[i * 4 + channel]! * alpha + 255 * (1 - alpha));
    }
    return { data, width, height };
  };
  return [plane(2), plane(1), plane(0)];
}

const mapPlanes = (page: Planes, change: (plane: Gray) => Gray): Planes => [change(page[0]), change(page[1]), change(page[2])];

function crop({ data, width, height }: Gray, x0: number, y0: number, cropWidth: number, cropHeight: number): Gray {
  const result = new Uint8Array(cropWidth * cropHeight);
  for (let y = 0; y < Math.min(cropHeight, height - y0); y += 1) {
    result.set(data.subarray((y0 + y) * width + x0, (y0 + y) * width + Math.min(width, x0 + cropWidth)), y * cropWidth);
  }
  return { data: result, width: cropWidth, height: cropHeight };
}

function normalize(page: Planes): Float32Array {
  const size = page[0].data.length;
  const input = new Float32Array(size * 3);
  page.forEach(({ data }, channel) => {
    for (let i = 0; i < size; i += 1) input[channel * size + i] = (data[i]! / 255 - MEAN[channel]!) / DEVIATION[channel]!;
  });
  return input;
}

async function turnUpright(page: Planes, models: PaddleModels): Promise<Planes> {
  const { width, height } = page[0];
  const scale = ORIENT_SHORT / Math.min(width, height);
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  const middle = mapPlanes(page, (plane) =>
    crop(resize(plane, w, h), Math.floor((w - ORIENT_SIDE) / 2), Math.floor((h - ORIENT_SIDE) / 2), ORIENT_SIDE, ORIENT_SIDE));
  const chances = await models.orient(normalize(middle), ORIENT_SIDE);
  const turns = chances.indexOf(Math.max(...chances));
  return turns === 0 || chances[turns]! < ORIENT_SURE ? page : mapPlanes(page, (plane) => rotateClockwise(plane, 4 - turns));
}

export interface FoundBox extends Box {
  /** Direction of the line in radians, or null for groups too short to tell. */
  tilt: number | null;
}

/** Groups touching text pixels into boxes, then grows each box, because the model marks only the core of a line. */
export function findBoxes(chances: Float32Array, width: number, height: number): FoundBox[] {
  const seen = new Uint8Array(chances.length);
  const boxes: FoundBox[] = [];
  for (let seed = 0; seed < chances.length; seed += 1) {
    if (seen[seed] || chances[seed]! <= TEXT_PIXEL) continue;
    seen[seed] = 1;
    const stack = [seed];
    let [count, sum, x0, y0, x1, y1] = [0, 0, width, height, 0, 0];
    let [sx, sy, sxx, syy, sxy] = [0, 0, 0, 0, 0];
    while (stack.length > 0) {
      const i = stack.pop()!;
      const [x, y] = [i % width, Math.floor(i / width)];
      count += 1;
      sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      sum += chances[i]!;
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x + 1), Math.min(y0, y), Math.max(y1, y + 1)];
      for (const next of [x > 0 ? i - 1 : -1, x + 1 < width ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= chances.length || seen[next] || chances[next]! <= TEXT_PIXEL) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    const [w, h] = [x1 - x0, y1 - y0];
    if (sum / count < TEXT_BOX || Math.min(w, h) < MIN_SIDE) continue;
    const grow = (w * h * GROW) / (2 * (w + h));
    const [vx, vy, vxy] = [sxx / count - (sx / count) ** 2, syy / count - (sy / count) ** 2, sxy / count - (sx * sy) / count ** 2];
    const spread = Math.hypot(vx - vy, 2 * vxy);
    const isLong = vx + vy + spread > MIN_ELONGATION * Math.max(0.1, vx + vy - spread);
    const tilt = isLong ? Math.atan2(2 * vxy, vx - vy) / 2 : null;
    boxes.push({ tilt, x0: Math.max(0, x0 - grow), y0: Math.max(0, y0 - grow), x1: Math.min(width, x1 + grow), y1: Math.min(height, y1 + grow) });
  }
  return boxes;
}

async function findLines(page: Planes, models: PaddleModels): Promise<FoundBox[]> {
  const { width, height } = page[0];
  const long = Math.max(width, height);
  const scale = Math.min(DETECT_MAX, Math.max(DETECT_MIN, long)) / long;
  const fit = (size: number): number => Math.max(DETECT_STEP, Math.round((size * scale) / DETECT_STEP) * DETECT_STEP);
  const [w, h] = [fit(width), fit(height)];
  const chances = await models.detect(normalize(mapPlanes(page, (plane) => resize(plane, w, h))), w, h);
  return findBoxes(chances, w, h).map(({ tilt, x0, y0, x1, y1 }) =>
    ({ tilt, x0: (x0 * width) / w, x1: (x1 * width) / w, y0: (y0 * height) / h, y1: (y1 * height) / h }));
}

/** Turns the picture around its middle. Corners that come into view are white. */
function straighten(plane: Gray, tilt: number): Gray {
  const { data, width, height } = plane;
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const [w, h] = [Math.ceil(width * cos + height * Math.abs(sin)), Math.ceil(height * cos + width * Math.abs(sin))];
  const result = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [dx, dy] = [x - w / 2, y - h / 2];
      const [fromX, fromY] = [dx * cos - dy * sin + width / 2, dx * sin + dy * cos + height / 2];
      const [left, top] = [Math.floor(fromX), Math.floor(fromY)];
      if (left < 0 || top < 0 || left + 1 >= width || top + 1 >= height) continue;
      const [fx, fy, i] = [fromX - left, fromY - top, top * width + left];
      result[y * w + x] = Math.round((data[i]! * (1 - fx) + data[i + 1]! * fx) * (1 - fy) + (data[i + width]! * (1 - fx) + data[i + width + 1]! * fx) * fy);
    }
  }
  return { data: result, width: w, height: h };
}

function pageTilt(boxes: readonly FoundBox[]): number {
  const tilts = boxes.flatMap(({ tilt }) => (tilt !== null && Math.abs(tilt) < MAX_TILT ? [tilt] : [])).sort((a, b) => a - b);
  const middle = tilts[Math.floor(tilts.length / 2)] ?? 0;
  return Math.abs(middle) < MIN_TILT ? 0 : middle;
}

/** Repeats and blanks (0) are dropped. The character after the last one in the list is a space. */
export function decodeLine(chances: Float32Array, characters: readonly string[]): { text: string; confidence: number } {
  const classes = characters.length + 2;
  let [text, sum, kept, previous] = ['', 0, 0, 0];
  for (let start = 0; start < chances.length; start += classes) {
    let best = 0;
    for (let k = 1; k < classes; k += 1) if (chances[start + k]! > chances[start + best]!) best = k;
    if (best !== 0 && best !== previous) {
      text += characters[best - 1] ?? ' ';
      sum += chances[start + best]!;
      kept += 1;
    }
    previous = best;
  }
  return { text: text.trim(), confidence: kept > 0 ? sum / kept : 0 };
}

async function readLine(page: Planes, box: Box, models: PaddleModels): Promise<{ text: string; confidence: number }> {
  const [x0, y0] = [Math.floor(box.x0), Math.floor(box.y0)];
  const [w, h] = [Math.max(1, Math.ceil(box.x1) - x0), Math.max(1, Math.ceil(box.y1) - y0)];
  const isTall = h > w * 1.5; // Vertical text reads top to bottom.
  const [lineWidth, lineHeight] = isTall ? [h, w] : [w, h];
  const width = Math.min(LINE_MAX_WIDTH, Math.max(1, Math.ceil((lineWidth * LINE_HEIGHT) / lineHeight)));
  const padded = Math.max(LINE_MIN_WIDTH, width);
  const input = new Float32Array(3 * LINE_HEIGHT * padded);
  page.forEach((plane, channel) => {
    const cut = crop(plane, x0, y0, w, h);
    const { data } = resize(isTall ? rotateClockwise(cut, 3) : cut, width, LINE_HEIGHT);
    data.forEach((value, i) => {
      input[(channel * LINE_HEIGHT + Math.floor(i / width)) * padded + (i % width)] = value / 127.5 - 1;
    });
  });
  return decodeLine(await models.recognize(input, padded, LINE_HEIGHT), models.characters);
}

export async function readPage(image: Planes, models: PaddleModels, onProgress: (done: number, total: number) => void = () => {}): Promise<string> {
  let page = await turnUpright(image, models);
  let boxes = await findLines(page, models);
  const tilt = pageTilt(boxes);
  if (tilt !== 0) {
    page = mapPlanes(page, (plane) => straighten(plane, tilt));
    boxes = await findLines(page, models);
  }
  const lines: TextLine[] = [];
  for (const [i, box] of boxes.entries()) {
    const { text, confidence } = await readLine(page, box, models);
    if (text && confidence >= MIN_CONFIDENCE) lines.push({ x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, text });
    onProgress(i + 1, boxes.length);
  }
  return layoutText(lines);
}
