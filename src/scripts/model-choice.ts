import { find } from './dom';

export type Quality = 'best' | 'small';

/** The large models use half-precision numbers, which not every graphics chip supports. */
async function hasFastGraphics(): Promise<boolean> {
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    return adapter?.features.has('shader-f16') ?? false;
  } catch (error) {
    console.warn(error);
    return false;
  }
}

/** Starts on the best model this device can run well. Phones start on the small one, to save mobile data. */
export function setupModelChoice(root: HTMLElement): () => Promise<Quality> {
  const select = find<HTMLSelectElement>(root, '#model');
  const best = select.options[0]!;
  const ready = (async () => {
    if (select.dataset['needsGpu'] === undefined) return;
    const isFast = await hasFastGraphics();
    if (!isFast) {
      best.disabled = true;
      best.textContent = 'Best (needs a newer browser or graphics chip)';
    }
    if (!isFast || matchMedia('(pointer: coarse)').matches) select.value = 'small';
  })();
  return async () => {
    await ready;
    return select.value as Quality;
  };
}
