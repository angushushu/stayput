/** One item on a page that can be moved, resized and deleted. */
import type { Box, Content } from '../lib/pdf-marks';
import { element } from './dom';
import { svgPicture } from './ink-pad';

const MIN_SIDE = 0.01;
const STEP = 0.005;
const CLICK_DISTANCE = 4;
const clamp = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), Math.max(low, high));

export interface PlacedMark {
  node: HTMLElement;
  read(): { content: Content; box: Box };
}

function renderContent(content: Content, pageWidth: number): { node: Element; input?: HTMLInputElement } {
  if (content.kind === 'ink') return { node: svgPicture(content.drawing.path, content.drawing.width, content.drawing.height, content.color) };
  if (content.kind === 'image') return { node: element('img', { src: URL.createObjectURL(new Blob([content.png as Uint8Array<ArrayBuffer>], { type: 'image/png' })), alt: 'Your picture', draggable: false }) };
  if (content.kind === 'highlight') return { node: element('div', { className: 'marker' }) };
  const input = element('input', { type: 'text', value: content.text, ariaLabel: 'Text on the page', autocomplete: 'off', spellcheck: false });
  input.style.color = content.color;
  input.style.fontSize = `${(content.size / pageWidth) * 100}cqw`; // Follows the width of the page on screen.
  const fit = (): void => { input.size = Math.max(4, input.value.length + 1); };
  input.addEventListener('input', fit);
  fit();
  return { node: input, input };
}

export function placeMark(sheet: HTMLElement, pageWidth: number, content: Content, start: Box, onRemove: (mark: PlacedMark) => void): PlacedMark {
  let box = start;
  const { node: picture, input } = renderContent(content, pageWidth);
  const isLocked = content.kind === 'ink' || content.kind === 'image'; // Keeps its proportions.
  const remove = element('button', { type: 'button', className: 'mark-remove', textContent: '×', ariaLabel: 'Delete' });
  const corner = element('span', { className: 'mark-corner' });
  const node = element('div', { className: `mark mark-${content.kind}`, tabIndex: 0, role: 'group', ariaLabel: `${content.kind} mark. Arrow keys move it.` }, picture, remove);
  if (!input) node.append(corner);

  const show = (next: Box): void => {
    box = { ...next, x: clamp(next.x, 0, 1 - next.width), y: clamp(next.y, 0, 1 - next.height) };
    node.style.left = `${box.x * 100}%`;
    node.style.top = `${box.y * 100}%`;
    if (input) return;
    node.style.width = `${box.width * 100}%`;
    node.style.height = `${box.height * 100}%`;
  };
  const resize = (from: Box, right: number, down: number): Box => {
    const width = clamp(from.width + right, MIN_SIDE, 1 - from.x);
    if (!isLocked) return { ...from, width, height: clamp(from.height + down, MIN_SIDE, 1 - from.y) };
    const scale = Math.min(width / from.width, (1 - from.y) / from.height);
    return { ...from, width: from.width * scale, height: from.height * scale };
  };
  const mark: PlacedMark = {
    node,
    read: () => ({ content: content.kind === 'text' ? { ...content, text: input!.value } : content, box }),
  };
  const discard = (): void => {
    node.remove();
    onRemove(mark);
  };

  node.addEventListener('pointerdown', (event) => {
    event.stopPropagation(); // The page would add another mark.
    if (event.target === remove || (event.target === input && document.activeElement === input)) return;
    event.preventDefault();
    const [from, isCorner, area] = [box, event.target === corner, sheet.getBoundingClientRect()];
    node.setPointerCapture(event.pointerId);
    node.focus({ preventScroll: true });
    const move = (next: PointerEvent): void => {
      const [right, down] = [(next.clientX - event.clientX) / area.width, (next.clientY - event.clientY) / area.height];
      show(isCorner ? resize(from, right, down) : { ...from, x: from.x + right, y: from.y + down });
    };
    const stop = (next: PointerEvent): void => {
      node.removeEventListener('pointermove', move);
      const isClick = Math.hypot(next.clientX - event.clientX, next.clientY - event.clientY) < CLICK_DISTANCE;
      if (isClick) input?.focus();
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', stop, { once: true });
    node.addEventListener('pointercancel', stop, { once: true });
  });
  node.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.target !== node) return;
    const directions: Record<string, readonly [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
    const direction = directions[event.key];
    if (event.key === 'Delete' || event.key === 'Backspace') discard();
    else if (direction) show({ ...box, x: box.x + direction[0], y: box.y + direction[1] });
    else return;
    event.preventDefault();
  });
  remove.addEventListener('click', discard);
  show(start);
  sheet.append(node);
  (input ?? node).focus({ preventScroll: true });
  return mark;
}
