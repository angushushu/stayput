/** Greyscale pictures as plain arrays, so the OCR steps can be tested without a browser. */
export interface Gray {
  data: Uint8Array;
  width: number;
  height: number;
}

/** Transparent areas count as white paper. */
export function grayFromRgba(rgba: Uint8ClampedArray, width: number, height: number): Gray {
  const data = Uint8Array.from({ length: width * height }, (_, i) => {
    const alpha = rgba[i * 4 + 3]! / 255;
    const luma = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!;
    return Math.round(luma * alpha + 255 * (1 - alpha));
  });
  return { data, width, height };
}

/** Source pixels and weights for each output pixel: area average going down, linear going up. */
function resampleWeights(from: number, to: number): { start: number; weights: number[] }[] {
  const scale = from / to;
  return Array.from({ length: to }, (_, i) => {
    if (scale > 1) {
      const [low, high] = [i * scale, Math.min(from, (i + 1) * scale)];
      const start = Math.floor(low);
      const count = Math.max(1, Math.ceil(high - 1e-9) - start);
      const weights = Array.from({ length: count }, (_, k) =>
        (Math.min(high, start + k + 1) - Math.max(low, start + k)) / (high - low));
      return { start, weights };
    }
    const center = Math.min(from - 1, Math.max(0, (i + 0.5) * scale - 0.5));
    const start = Math.min(from - 1, Math.floor(center));
    const fraction = center - start;
    return start + 1 < from ? { start, weights: [1 - fraction, fraction] } : { start, weights: [1] };
  });
}

export function resize(image: Gray, width: number, height: number): Gray {
  if (width === image.width && height === image.height) return image;
  const columns = resampleWeights(image.width, width);
  const rows = resampleWeights(image.height, height);
  const wide = new Float32Array(width * image.height);
  for (let y = 0; y < image.height; y += 1) {
    const offset = y * image.width;
    columns.forEach(({ start, weights }, x) => {
      let sum = 0;
      for (let k = 0; k < weights.length; k += 1) sum += image.data[offset + start + k]! * weights[k]!;
      wide[y * width + x] = sum;
    });
  }
  const data = new Uint8Array(width * height);
  rows.forEach(({ start, weights }, y) => {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let k = 0; k < weights.length; k += 1) sum += wide[(start + k) * width + x]! * weights[k]!;
      data[y * width + x] = Math.round(sum);
    }
  });
  return { data, width, height };
}

export function rotateClockwise(image: Gray, quarterTurns: number): Gray {
  const turns = ((quarterTurns % 4) + 4) % 4;
  if (turns === 0) return image;
  const { width, height } = image;
  const data = new Uint8Array(width * height);
  for (let y = 0; y < width; y += 1) {
    for (let x = 0; x < height; x += 1) data[y * height + x] = image.data[(height - 1 - x) * width + y]!;
  }
  return rotateClockwise({ data, width: height, height: width }, turns - 1);
}
