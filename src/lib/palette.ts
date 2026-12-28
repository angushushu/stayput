/** Main colours of a picture, found by grouping its pixels in a space that matches how we see colour. */
export interface Swatch {
  hex: string;
  rgb: readonly [number, number, number];
  /** Part of the picture, from 0 to 1. */
  share: number;
}
type Color = readonly [number, number, number];

const ROUNDS = 12;
const toLinear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const toGamma = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

function toLab(r: number, g: number, b: number): Color {
  const [R, G, B] = [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function toRgb([L, a, b]: Color): Color {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = (value: number): number => Math.round(255 * toGamma(Math.min(1, Math.max(0, value))));
  return [
    channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const distance = (a: Color, b: Color): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const nearest = (color: Color, centers: readonly Color[]): number =>
  centers.reduce((best, center, i) => (distance(color, center) < distance(color, centers[best]!) ? i : best), 0);

/** Starts from the average, then keeps adding the colour that is furthest from those chosen so far. */
function pickCenters(colors: readonly Color[], count: number): Color[] {
  const mean = (k: 0 | 1 | 2): number => colors.reduce((sum, color) => sum + color[k], 0) / colors.length;
  const centers: Color[] = [[mean(0), mean(1), mean(2)]];
  const gaps = colors.map((color) => distance(color, centers[0]!));
  while (centers.length < count) {
    const furthest = gaps.reduce((best, gap, i) => (gap > gaps[best]! ? i : best), 0);
    if (gaps[furthest]! < 1e-5) break;
    const center = colors[furthest]!;
    centers.push(center);
    colors.forEach((color, i) => { gaps[i] = Math.min(gaps[i]!, distance(color, center)); });
  }
  return centers;
}

export function extractPalette(rgba: Uint8ClampedArray, count: number): Swatch[] {
  const colors: Color[] = [];
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3]! > 127) colors.push(toLab(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!));
  if (colors.length === 0) return [];
  let centers = pickCenters(colors, count);
  let sizes: number[] = [];
  for (let round = 0; round < ROUNDS; round += 1) {
    const sums = centers.map(() => [0, 0, 0, 0] as [number, number, number, number]);
    for (const color of colors) {
      const sum = sums[nearest(color, centers)]!;
      sum[0] += color[0]; sum[1] += color[1]; sum[2] += color[2]; sum[3] += 1;
    }
    centers = sums.map(([l, a, b, size], i): Color => (size > 0 ? [l / size, a / size, b / size] : centers[i]!));
    sizes = sums.map((sum) => sum[3]);
  }
  return centers.map((center, i): Swatch => {
    const rgb = toRgb(center);
    return { rgb, hex: `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`, share: sizes[i]! / colors.length };
  }).filter(({ share }) => share > 0).sort((a, b) => b.share - a.share);
}

export const paletteToCss = (swatches: readonly Swatch[]): string => `:root {\n${swatches.map(({ hex }, i) => `  --color-${i + 1}: ${hex};`).join('\n')}\n}`;
export const paletteToJson = (swatches: readonly Swatch[]): string =>
  JSON.stringify(swatches.map(({ hex, rgb, share }) => ({ hex, rgb, share: Number(share.toFixed(3)) })), null, 2);
