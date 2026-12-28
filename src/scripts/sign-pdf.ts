import { cropInk, type Drawing } from '../lib/ink';
import { addMarks, TEXT_BASELINE, type Box, type Content, type TextPainter } from '../lib/pdf-marks';
import { decodeDataUrl } from '../lib/format';
import { draw, largestScale, openPicture } from './canvas';
import { acceptFiles, describeError, element, find, saveBlob, toolRoot, UserFacingError } from './dom';
import { setupInkPad } from './ink-pad';
import { openPdf, toPdfBlob } from './pdf';
import { placeMark, type PlacedMark } from './pdf-mark';
import type { PdfView, Sheet } from './pdf-view';

const PEN_SIZE = 7;
const TEXT_IMAGE_SCALE = 4;
const TICK: Drawing = { width: 20, height: 16, path: 'M 1 8.5 L 3.2 6.2 L 7.6 10.6 L 17 0.8 L 19.2 3 L 7.6 15.2 Z' };
const CROSS: Drawing = { width: 16, height: 16, path: 'M 1 3 L 3 1 L 8 6 L 13 1 L 15 3 L 10 8 L 15 13 L 13 15 L 8 10 L 3 15 L 1 13 L 6 8 Z' };
type Tool = 'sign' | 'text' | 'tick' | 'cross' | 'highlight' | 'picture';
const HINTS: Record<Tool, string> = {
  sign: 'Click the page where the signature should go.', text: 'Click where the text should start, then type.',
  tick: 'Click a box to tick it.', cross: 'Click a box to cross it.', highlight: 'Drag across the words to highlight.',
  picture: 'Click the page where the picture should go.',
};
/** Width in points of a new mark. */
const WIDTHS = { sign: 150, tick: 13, cross: 12, picture: 120, highlight: 140 } as const;
const HIGHLIGHT_HEIGHT = 16;

const root = toolRoot();
const status = find<HTMLElement>(root, '.status');
const hint = find<HTMLElement>(root, '#hint');
const padBox = find<HTMLElement>(root, '#pad-box');
const pictureInput = find<HTMLInputElement>(root, '#picture');
const save = find<HTMLButtonElement>(root, '#save');
const redraw = find<HTMLButtonElement>(root, '#redraw');
const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-add]')];
const pad = setupInkPad(find<SVGSVGElement>(root, '#pad'), PEN_SIZE);
const valueOf = (id: string): string => find<HTMLInputElement>(root, `#${id}`).value;

let file: File | null = null;
let view: PdfView | null = null;
let tool: Tool | null = null;
let signature: Drawing | null = null;
let picture: { png: Uint8Array; ratio: number } | null = null;
let marks: { page: number; mark: PlacedMark }[] = [];

function choose(next: Tool | null): void {
  tool = next;
  buttons.forEach((button) => { button.ariaPressed = String(button.dataset['add'] === tool); });
  padBox.hidden = tool !== 'sign' || signature !== null;
  redraw.hidden = tool !== 'sign' || signature === null;
  const isReady = tool !== null && padBox.hidden && (tool !== 'picture' || picture !== null);
  hint.textContent = isReady ? HINTS[tool!] : tool === null ? 'Choose what to add. Click a mark to move, resize or delete it.' : '';
  root.classList.toggle('adding', isReady);
}

function contentFor(kind: Tool): Content | null {
  const color = valueOf('ink');
  switch (kind) {
    case 'text': return { kind, text: '', size: Number(valueOf('size')), color };
    case 'highlight': return { kind };
    case 'tick': return { kind: 'ink', drawing: TICK, color };
    case 'cross': return { kind: 'ink', drawing: CROSS, color };
    case 'sign': return signature && { kind: 'ink', drawing: signature, color };
    case 'picture': return picture && { kind: 'image', png: picture.png };
  }
}

/** Centred on the click, except text, which starts there. */
function boxFor(content: Content, sheet: Sheet, x: number, y: number): Box {
  const { width, height } = sheet.node.getBoundingClientRect();
  const pageHeight = (sheet.width * height) / width;
  if (content.kind === 'text') {
    const [w, h] = [40 / sheet.width, (content.size * 1.2) / pageHeight];
    return { x, y: y - h / 2, width: w, height: h };
  }
  const points = WIDTHS[tool as keyof typeof WIDTHS];
  const ratio = content.kind === 'ink' ? content.drawing.height / content.drawing.width : content.kind === 'image' ? picture!.ratio : HIGHLIGHT_HEIGHT / points;
  const [w, h] = [points / sheet.width, (points * ratio) / pageHeight];
  return { x: x - w / 2, y: y - h / 2, width: w, height: h };
}

function add(sheet: Sheet, page: number, x: number, y: number, dragged?: Box): void {
  const content = tool && contentFor(tool);
  if (!content) return;
  const mark = placeMark(sheet.node, sheet.width, content, dragged ?? boxFor(content, sheet, x, y), (removed) => {
    marks = marks.filter((entry) => entry.mark !== removed);
  });
  marks = [...marks, { page, mark }];
  status.textContent = '';
  if (tool === 'sign' || tool === 'picture') choose(null); // Usually wanted once.
}

function listenTo(sheet: Sheet, page: number): void {
  const { node } = sheet;
  const place = (event: PointerEvent): [number, number] => {
    const area = node.getBoundingClientRect();
    return [(event.clientX - area.left) / area.width, (event.clientY - area.top) / area.height];
  };
  let start: [number, number] | null = null;
  node.addEventListener('pointerdown', (event) => {
    if (tool !== 'highlight' || event.button !== 0) return;
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    start = place(event);
  });
  node.addEventListener('pointerup', (event) => {
    if (!start) return;
    const [[x1, y1], [x2, y2]] = [start, place(event)];
    start = null;
    const isDrag = Math.abs(x2 - x1) > 0.02;
    const [left, right] = [Math.max(0, Math.min(x1, x2)), Math.min(1, Math.max(x1, x2))];
    const [top, bottom] = [Math.max(0, Math.min(y1, y2)), Math.min(1, Math.max(y1, y2))];
    const pageHeight = (sheet.width * node.clientHeight) / node.clientWidth;
    const height = Math.max(HIGHLIGHT_HEIGHT / pageHeight, bottom - top);
    add(sheet, page, x1, y1, isDrag ? { x: left, y: (top + bottom - height) / 2, width: right - left, height } : undefined);
  });
  node.addEventListener('pointercancel', () => { start = null; });
  node.addEventListener('click', (event) => {
    if (tool !== 'highlight' && !(event.target as Element).closest('.mark')) add(sheet, page, ...place(event as PointerEvent));
  });
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') add(sheet, page, 0.5, 0.5);
  });
}

async function open(next: File): Promise<void> {
  if (marks.length > 0 && !confirm('Open another PDF? The marks on this one will be lost.')) return;
  status.textContent = 'Opening…';
  await openPdf(next); // Finds passwords and damage before anything is drawn.
  const { viewPdf } = await import('./pdf-view');
  view?.close();
  marks = [];
  file = next;
  view = await viewPdf(next, find(root, '#sheets'));
  view.sheets.forEach(listenTo);
  find<HTMLElement>(root, '#editor').hidden = false;
  status.textContent = '';
  choose(null);
}

const paintText: TextPainter = async (text, size, color) => {
  const canvas = element('canvas');
  const context = canvas.getContext('2d')!;
  const font = `${size * TEXT_IMAGE_SCALE}px Helvetica, Arial, sans-serif`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + TEXT_IMAGE_SCALE;
  canvas.height = Math.ceil(size * 1.3 * TEXT_IMAGE_SCALE);
  Object.assign(context, { font, fillStyle: color });
  context.fillText(text, 0, size * TEXT_BASELINE * TEXT_IMAGE_SCALE);
  return { png: decodeDataUrl(canvas.toDataURL('image/png'))!.bytes, width: canvas.width / TEXT_IMAGE_SCALE, height: canvas.height / TEXT_IMAGE_SCALE };
};

async function write(): Promise<string> {
  const found = marks.map(({ page, mark }) => ({ page, ...mark.read() }))
    .filter(({ content }) => content.kind !== 'text' || content.text.trim() !== '');
  if (!file || found.length === 0) throw new UserFacingError('Add something to the page first.');
  const pdf = await openPdf(file);
  await addMarks(pdf, found.map(({ page, box, content }) => ({ ...content, page, box })), paintText);
  const name = `${file.name.replace(/\.pdf$/i, '')}-signed.pdf`;
  saveBlob(await toPdfBlob(pdf), name);
  return `Saved ${name}.`;
}

const attempt = (task: () => Promise<string | void>) => async (): Promise<void> => {
  try {
    status.textContent = (await task()) ?? status.textContent;
  } catch (error) {
    status.textContent = describeError(error);
  }
};

acceptFiles(root, ([next]) => { if (next) void attempt(() => open(next))(); });
save.addEventListener('click', () => void attempt(write)());
buttons.forEach((button) => button.addEventListener('click', () => {
  const next = button.dataset['add'] as Tool;
  if (next === 'picture') pictureInput.click();
  else choose(next === tool ? null : next);
}));
find(root, '#use').addEventListener('click', () => {
  signature = cropInk(pad.get(), PEN_SIZE);
  choose('sign');
});
find(root, '#clear').addEventListener('click', () => pad.set([]));
redraw.addEventListener('click', () => {
  signature = null;
  choose('sign');
});
pictureInput.addEventListener('change', () => void attempt(async () => {
  const [chosen] = pictureInput.files ?? [];
  if (!chosen) return;
  const opened = await openPicture(chosen);
  try {
    const canvas = draw(opened, Math.min(largestScale(opened), 1600 / Math.max(opened.width, opened.height)));
    picture = { png: decodeDataUrl(canvas.toDataURL('image/png'))!.bytes, ratio: opened.height / opened.width };
  } finally {
    opened.close();
    pictureInput.value = '';
  }
  choose('picture');
})());
