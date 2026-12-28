import { strokesToPath, type InkPoint, type Stroke } from '../lib/ink';

const SVG = 'http://www.w3.org/2000/svg';

export function svgPath(d: string, color = 'currentColor'): SVGPathElement {
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', color);
  return path;
}

export function svgPicture(d: string, width: number, height: number, color?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.append(svgPath(d, color));
  return svg;
}

export interface InkPad {
  get(): readonly Stroke[];
  set(strokes: readonly Stroke[]): void;
}

/** Lets people draw on an <svg class="pad"> with a pen, finger or mouse. */
export function setupInkPad(svg: SVGSVGElement, penSize: number, onChange: (strokes: readonly Stroke[]) => void = () => {}): InkPad {
  const ink = svgPath('');
  svg.append(ink);
  let strokes: readonly Stroke[] = [];
  let current: InkPoint[] | null = null;

  const render = (): void => ink.setAttribute('d', strokesToPath(current ? [...strokes, current] : strokes, penSize));
  const pointFrom = (event: PointerEvent): InkPoint => {
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return [x, y, event.pointerType === 'pen' ? event.pressure : 0.5];
  };

  svg.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || current) return;
    event.preventDefault();
    svg.setPointerCapture(event.pointerId);
    current = [pointFrom(event)];
    render();
  });
  svg.addEventListener('pointermove', (event) => {
    if (!current || !svg.hasPointerCapture(event.pointerId)) return;
    current.push(...(event.getCoalescedEvents?.() ?? [event]).map(pointFrom));
    render();
  });
  const finish = (): void => {
    if (!current) return;
    strokes = [...strokes, current];
    current = null;
    render();
    onChange(strokes);
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', finish);

  return {
    get: () => strokes,
    set: (next) => {
      strokes = next;
      render();
    },
  };
}
