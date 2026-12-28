export class TargetUnreachableError extends Error {
  override name = 'TargetUnreachableError';
}

export type Encode<T extends { size: number }> = (quality: number, scale: number) => Promise<T>;

export interface CompressResult<T> {
  output: T;
  quality: number;
  scale: number;
}

const MAX_QUALITY = 0.92;
/** Below this, artefacts look worse than a smaller picture would. */
const MIN_QUALITY = 0.4;
const QUALITY_STEPS = 6;
const MIN_SCALE = 0.02;
const SCALE_MARGIN = 0.95;

async function findBestQuality<T extends { size: number }>(
  encode: Encode<T>, targetBytes: number, scale: number, fallback: T,
): Promise<CompressResult<T>> {
  let best: CompressResult<T> = { output: fallback, quality: MIN_QUALITY, scale };
  let low = MIN_QUALITY;
  let high = MAX_QUALITY;
  for (let step = 0; step < QUALITY_STEPS; step += 1) {
    const quality = (low + high) / 2;
    const output = await encode(quality, scale);
    if (output.size <= targetBytes) {
      best = { output, quality, scale };
      low = quality;
    } else {
      high = quality;
    }
  }
  return best;
}

/** Finds the best-looking encoding that fits: lowers quality first, then dimensions. */
export async function compressToTarget<T extends { size: number }>(
  encode: Encode<T>,
  { targetBytes, maxScale = 1 }: { targetBytes: number; maxScale?: number },
): Promise<CompressResult<T>> {
  if (!Number.isFinite(targetBytes) || targetBytes <= 0) throw new RangeError('Target size must be above zero.');

  const full = await encode(MAX_QUALITY, maxScale);
  if (full.size <= targetBytes) return { output: full, quality: MAX_QUALITY, scale: maxScale };

  let scale = maxScale;
  while (scale >= MIN_SCALE) {
    const smallest = await encode(MIN_QUALITY, scale);
    if (smallest.size <= targetBytes) return findBestQuality(encode, targetBytes, scale, smallest);
    scale *= Math.sqrt(targetBytes / smallest.size) * SCALE_MARGIN;
  }
  throw new TargetUnreachableError('This image cannot be made that small. Try a larger target size.');
}
