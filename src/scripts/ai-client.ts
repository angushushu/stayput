import type { Cue } from '../lib/subtitles';
import type { Report } from '../workers/protocol';
import { createWorkerClient } from './worker-client';

const call = createWorkerClient(() => new Worker(new URL('../workers/ai.worker.ts', import.meta.url), { type: 'module' }));

export const embed = (texts: readonly string[], report: Report): Promise<number[][]> => call('embed', { texts }, report);

export const transcribe = (
  request: { audio: Float32Array; model: string; language: string }, report: Report,
): Promise<{ text: string; cues: Cue[] }> => call('transcribe', request, report);

export const removeBackground = (image: ImageData, report: Report): Promise<{ data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }> =>
  call('removeBackground', toPayload(image), report);

export const label = (image: ImageData, report: Report): Promise<{ label: string; score: number }[]> => call('label', toPayload(image), report);

const toPayload = ({ data, width, height }: ImageData) => ({ data, width, height });
