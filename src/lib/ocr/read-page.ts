/** Page to text with the Indra Tiny models: turn upright, find lines, read lines. */
import { resize, rotateClockwise, type Gray } from './gray';
import { layoutText, type TextLine } from './layout';
import { cropLine, decodeBoxes, LINE_INPUT_HEIGHT, type Box, type LineInput } from './lines';

/** The three models, whichever runtime they run on. */
export interface OcrModels {
  /** Probabilities for 0, 1, 2 or 3 quarter turns counter-clockwise, then vertical text. */
  orient(ink: Float32Array, side: number): Promise<Float32Array>;
  /** Core logit, distance up and distance down, at half the input size. */
  detect(ink: Float32Array, width: number, height: number): Promise<Float32Array>;
  recognize(ink: Float32Array, height: number, width: number): Promise<{ ids: ArrayLike<number | bigint>; logits: Float32Array }>;
  vocabulary: readonly string[];
}

const ORIENT_SIDE = 768;
const ORIENT_SURE = 0.95;
const TRIAL_LINES = 8;
/** Pages are nearly always upright, so a turn has to read clearly better. */
const TURN_MARGIN = 0.05;
const DETECT_SIDE = 1024;
const DETECT_MAX_SIDE = 2048;
/** Lines smaller than this at detector size are worth a second look at a larger size. */
const SMALL_LINE = 9;
const TARGET_LINE = 12;
/** Lines below this are usually noise. */
const MIN_CONFIDENCE = 0.5;

/** Shrinks or grows to fit, with 1 for ink and 0 for paper and padding. */
function toInk(page: Gray, longSide: number, padTo: (size: number) => number) {
  const scale = longSide / Math.max(page.width, page.height);
  const small = resize(page, Math.max(1, Math.round(page.width * scale)), Math.max(1, Math.round(page.height * scale)));
  const [width, height] = [padTo(small.width), padTo(small.height)];
  const ink = new Float32Array(width * height);
  small.data.forEach((value, i) => {
    ink[Math.floor(i / small.width) * width + (i % small.width)] = 1 - value / 255;
  });
  return { ink, width, height, scale };
}

async function detectAt(page: Gray, side: number, models: OcrModels): Promise<{ boxes: Box[]; scale: number }> {
  const { ink, width, height, scale } = toInk(page, side, (size) => Math.ceil(size / 32) * 32);
  return { boxes: decodeBoxes(await models.detect(ink, width, height), width / 2, height / 2), scale };
}

/** From detector size back to page size. */
function unscale({ x0, y0, x1, y1 }: Box, scale: number, page: Gray): Box {
  const clip = (value: number, limit: number): number => Math.min(limit, Math.max(0, value / scale));
  return { x0: clip(x0, page.width), x1: clip(x1, page.width), y0: clip(y0, page.height), y1: clip(y1, page.height) };
}

async function findLines(page: Gray, models: OcrModels): Promise<Box[]> {
  let found = await detectAt(page, DETECT_SIDE, models);
  const heights = found.boxes.map((box) => box.y1 - box.y0).sort((a, b) => a - b);
  const typical = heights[Math.floor(heights.length / 2)] ?? 0;
  if (heights.length >= 8 && typical < SMALL_LINE) {
    const side = Math.floor(Math.min(DETECT_MAX_SIDE, (DETECT_SIDE * TARGET_LINE) / Math.max(typical, 1)) / 32) * 32;
    if (side > DETECT_SIDE) found = await detectAt(page, side, models);
  }
  return found.boxes.map((box) => unscale(box, found.scale, page));
}

/** Reads one line. CTC output: repeats and blanks (0) are dropped. */
async function readLine({ ink, width }: LineInput, models: OcrModels): Promise<{ text: string; confidence: number }> {
  const padded = Math.ceil(Math.max(width, 32) / 8) * 8;
  const input = new Float32Array(padded * LINE_INPUT_HEIGHT);
  for (let y = 0; y < LINE_INPUT_HEIGHT; y += 1) input.set(ink.subarray(y * width, (y + 1) * width), y * padded);
  const { ids, logits } = await models.recognize(input, LINE_INPUT_HEIGHT, padded);
  const steps = Array.from(ids, Number);
  const kept = steps.map((id, step) => ({ id, step })).filter(({ id, step }) => id !== 0 && id !== steps[step - 1]);
  if (kept.length === 0) return { text: '', confidence: 0 };
  const classes = logits.length / steps.length;
  const confidence = kept.reduce((sum, { step }) => {
    const row = logits.subarray(step * classes, (step + 1) * classes);
    const peak = row.reduce((a, b) => Math.max(a, b), -Infinity);
    return sum + 1 / row.reduce((total, value) => total + Math.exp(value - peak), 0);
  }, 0) / kept.length;
  return { text: kept.map(({ id }) => models.vocabulary[id - 1] ?? '').join('').trim(), confidence };
}

/** Average confidence of the longest lines. A page that is the wrong way up reads badly. */
async function trialConfidence(page: Gray, models: OcrModels): Promise<number> {
  const { boxes, scale } = await detectAt(page, DETECT_SIDE, models);
  const longest = boxes.toSorted((a, b) => b.x1 - b.x0 - (a.x1 - a.x0)).slice(0, TRIAL_LINES);
  let sum = 0;
  for (const box of longest) sum += (await readLine(cropLine(page, unscale(box, scale, page)), models)).confidence;
  return longest.length > 0 ? sum / longest.length : 0;
}

async function turnUpright(page: Gray, models: OcrModels): Promise<Gray> {
  const { ink } = toInk(page, ORIENT_SIDE, () => ORIENT_SIDE);
  const chances = await models.orient(ink, ORIENT_SIDE);
  if (chances[0]! > ORIENT_SURE) return page;
  // The orientation model is unsure about pages with little text, so let the reader decide.
  let best = { page, confidence: await trialConfidence(page, models) };
  for (const turns of [1, 2, 3]) {
    const turned = rotateClockwise(page, turns);
    const confidence = await trialConfidence(turned, models);
    if (confidence > best.confidence + TURN_MARGIN) best = { page: turned, confidence };
  }
  return best.page;
}

export async function readPage(image: Gray, models: OcrModels, onProgress: (done: number, total: number) => void = () => {}): Promise<string> {
  const page = await turnUpright(image, models);
  const boxes = await findLines(page, models);
  const lines: TextLine[] = [];
  for (const [i, box] of boxes.entries()) {
    const { text, confidence } = await readLine(cropLine(page, box), models);
    if (text && confidence >= MIN_CONFIDENCE) lines.push({ ...box, text });
    onProgress(i + 1, boxes.length);
  }
  return layoutText(lines);
}
