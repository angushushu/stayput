import { encode } from './canvas';
import { describeError, find, saveBlob, toolRoot } from './dom';

const SIDE = 900;
const MIDDLE = SIDE / 2;
const RING = 410;
const SEAL_MARGIN = 90;
const root = toolRoot();
const canvas = find<HTMLCanvasElement>(root, 'canvas');
const context = canvas.getContext('2d')!;
const valueOf = (id: string): string => find<HTMLInputElement>(root, `#${id}`).value.trim();

/** The largest size, up to `size`, at which the text fits. */
function setFont(text: string, size: number, room: number, weight = 700): number {
  context.font = `${weight} ${size}px ${valueOf('font')}`;
  const width = context.measureText(text).width;
  const fitted = width > room ? (size * room) / width : size;
  context.font = `${weight} ${fitted}px ${valueOf('font')}`;
  return fitted;
}

function drawCentered(text: string, y: number, size: number, room: number): void {
  setFont(text, size, room);
  context.fillText(text, MIDDLE, y);
}

/** Letters stand on the inside of the ring: over the top, or along the bottom the right way up. */
function drawArc(text: string, radius: number, isTop: boolean): void {
  setFont(text, 82, radius * Math.PI * 0.72);
  const letters = [...text].map((letter) => ({ letter, angle: (context.measureText(letter).width + 6) / radius }));
  const total = letters.reduce((sum, { angle }) => sum + angle, 0);
  let position = -total / 2;
  for (const { letter, angle } of letters) {
    const turn = position + angle / 2;
    context.save();
    context.translate(MIDDLE, MIDDLE);
    context.rotate(isTop ? turn : -turn);
    context.fillText(letter, 0, isTop ? -radius : radius);
    context.restore();
    position += angle;
  }
}

function drawRound(): void {
  for (const [radius, width] of [[RING, 22], [RING - 30, 6], [225, 6]] as const) {
    context.lineWidth = width;
    context.beginPath();
    context.arc(MIDDLE, MIDDLE, radius, 0, Math.PI * 2);
    context.stroke();
  }
  drawArc(valueOf('top').toUpperCase(), 302, true);
  drawArc(valueOf('bottom').toUpperCase(), 302, false);
  drawCentered(valueOf('middle'), MIDDLE, 130, 390);
}

function drawOblong(): void {
  context.lineWidth = 22;
  context.beginPath();
  context.roundRect(40, 240, SIDE - 80, 420, 34);
  context.stroke();
  context.lineWidth = 6;
  context.beginPath();
  context.roundRect(66, 266, SIDE - 132, 368, 20);
  context.stroke();
  drawCentered(valueOf('top'), 325, 54, 720);
  drawCentered(valueOf('middle'), MIDDLE + 5, 170, 720);
  drawCentered(valueOf('bottom'), 580, 54, 720);
}

/** Up to four letters in a grid, read from the right as on a traditional seal. Longer names go on one line. */
function drawSquare(): void {
  const letters = [...valueOf('middle')];
  context.beginPath();
  context.roundRect(SEAL_MARGIN, SEAL_MARGIN, SIDE - SEAL_MARGIN * 2, SIDE - SEAL_MARGIN * 2, 40);
  context.fill();
  context.globalCompositeOperation = 'destination-out'; // The letters are cut out of the ink.
  if (letters.length > 4) drawCentered(letters.join(''), MIDDLE, 260, 620);
  else {
    const isGrid = letters.length > 2;
    const cell = isGrid ? 320 : 330;
    letters.forEach((letter, i) => {
      const [column, row] = isGrid ? [Math.floor(i / 2), i % 2] : [0, i];
      const x = isGrid ? MIDDLE + cell / 2 - column * cell : MIDDLE;
      const y = letters.length === 1 || (letters.length === 3 && i === 2) ? MIDDLE : MIDDLE + (row - 0.5) * cell;
      setFont(letter, letters.length === 1 ? 520 : 300, 560);
      context.fillText(letter, x, y);
    });
  }
  context.globalCompositeOperation = 'source-over';
}

/** The same speckles every time, so the preview does not flicker while typing. */
function wearInk(): void {
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  context.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i += 1) {
    context.globalAlpha = 0.25 + random() * 0.6;
    context.beginPath();
    context.arc(random() * SIDE, random() * SIDE, random() ** 3 * 7 + 0.8, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
}

function update(): void {
  const shape = valueOf('shape');
  root.querySelectorAll<HTMLElement>('[data-for]').forEach((node) => { node.hidden = !node.dataset['for']!.split(' ').includes(shape); });
  context.clearRect(0, 0, SIDE, SIDE);
  context.fillStyle = context.strokeStyle = valueOf('color');
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  ({ round: drawRound, oblong: drawOblong, square: drawSquare })[shape]!();
  if (find<HTMLInputElement>(root, '#worn').checked) wearInk();
}

root.addEventListener('input', update);
find(root, '#save').addEventListener('click', async () => {
  try {
    saveBlob(await encode(canvas, 'image/png'), 'stamp.png');
  } catch (error) {
    find(root, '.status').textContent = describeError(error);
  }
});
update();
