import { getStroke } from 'perfect-freehand';

/** Where the pen was, and how hard it pressed from 0 to 1. A mouse always reports 0.5. */
export type InkPoint = readonly [x: number, y: number, pressure: number];
export type Stroke = readonly InkPoint[];

const NO_PRESSURE = 0.5;
const round = (value: number): number => Math.round(value * 100) / 100;

/** The outline of one stroke as a closed shape. */
export function strokeOutline(stroke: Stroke, size: number): [number, number][] {
  const isMouse = stroke.every(([, , pressure]) => pressure === NO_PRESSURE);
  return getStroke(stroke.map((point) => [...point]), { size, thinning: 0.3, smoothing: 0.6, streamline: 0.4, simulatePressure: isMouse, last: true }) as [number, number][];
}

/** An SVG path to fill, not to draw as a line. */
export function strokesToPath(strokes: readonly Stroke[], size: number, [left, top]: readonly [number, number] = [0, 0]): string {
  return strokes.map((stroke) => {
    const outline = strokeOutline(stroke, size).map(([x, y]) => [round(x - left), round(y - top)] as const);
    if (outline.length < 3) return '';
    const curves = outline.map(([x, y], i) => {
      const [nextX, nextY] = outline[(i + 1) % outline.length]!;
      return `Q ${x} ${y} ${round((x + nextX) / 2)} ${round((y + nextY) / 2)}`;
    });
    const [first, last] = [outline[0]!, outline.at(-1)!];
    return `M ${round((first[0] + last[0]) / 2)} ${round((first[1] + last[1]) / 2)} ${curves.join(' ')} Z`;
  }).filter(Boolean).join(' ');
}

export interface Drawing {
  path: string;
  width: number;
  height: number;
}

/** Cuts the empty space around the strokes. Null when nothing was drawn. */
export function cropInk(strokes: readonly Stroke[], size: number): Drawing | null {
  const points = strokes.flatMap((stroke) => strokeOutline(stroke, size));
  if (points.length === 0) return null;
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [left, top] = [xs.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.min(a, b))];
  const [right, bottom] = [xs.reduce((a, b) => Math.max(a, b)), ys.reduce((a, b) => Math.max(a, b))];
  return { path: strokesToPath(strokes, size, [left, top]), width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}
