import { extractPalette, paletteToCss, paletteToJson, type Swatch } from '../lib/palette';
import { readPixels } from './canvas';
import { acceptFiles, copyText, describeError, element, find, toolRoot } from './dom';

const SAMPLE_SIDE = 160;
const SVG = 'http://www.w3.org/2000/svg';
const root = toolRoot();
const status = find<HTMLElement>(root, '.status');
const picture = find<HTMLImageElement>(root, '.picture');
const list = find<HTMLElement>(root, '.swatches');
const count = find<HTMLSelectElement>(root, '#count');
let pixels: Uint8ClampedArray | null = null;
let swatches: Swatch[] = [];

/** An SVG, because the page does not allow colours written into style attributes. */
function renderColor(hex: string): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  const fill = document.createElementNS(SVG, 'rect');
  for (const [name, value] of Object.entries({ width: '100%', height: '100%', fill: hex })) fill.setAttribute(name, value);
  svg.append(fill);
  return svg;
}

function renderSwatch({ hex, rgb, share }: Swatch): HTMLLIElement {
  const label = element('span', { textContent: hex });
  const button = element('button', { type: 'button', ariaLabel: `Copy ${hex}` }, renderColor(hex), label,
    element('small', { textContent: `rgb(${rgb.join(', ')})` }), element('small', { textContent: `${Math.round(share * 100)}%` }));
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(hex);
    label.textContent = 'Copied';
    setTimeout(() => { label.textContent = hex; }, 1200);
  });
  return element('li', {}, button);
}

function update(): void {
  if (!pixels) return;
  swatches = extractPalette(pixels, Number(count.value));
  list.replaceChildren(...swatches.map(renderSwatch));
  find<HTMLElement>(root, '#exports').hidden = swatches.length === 0;
  status.textContent = swatches.length > 0 ? 'Click a color to copy it.' : 'This picture is completely transparent.';
}

acceptFiles(root, async ([file]) => {
  if (!file) return;
  try {
    pixels = (await readPixels(file, SAMPLE_SIDE)).data;
    if (picture.src) URL.revokeObjectURL(picture.src);
    picture.src = URL.createObjectURL(file);
    picture.hidden = false;
    update();
  } catch (error) {
    status.textContent = describeError(error);
  }
});
count.addEventListener('change', update);
const copyAs = (id: string, format: (swatches: readonly Swatch[]) => string): void => {
  const button = find<HTMLButtonElement>(root, `#${id}`);
  button.addEventListener('click', () => void copyText(button, format(swatches)));
};
copyAs('css', paletteToCss);
copyAs('json', paletteToJson);
