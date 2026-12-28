import type { ChatMessage } from '../lib/lighthouse';
import type { Cue } from '../lib/subtitles';
import type { Report } from '../workers/protocol';
import type { Quality } from './model-choice';
import { createWorkerClient } from './worker-client';

const call = createWorkerClient(() => new Worker(new URL('../workers/ai.worker.ts', import.meta.url), { type: 'module' }));

export const embed = (texts: readonly string[], kind: 'question' | 'passage', quality: Quality, report: Report): Promise<number[][]> =>
  call('embed', { texts, kind, quality }, report);

export const transcribe = (
  request: { audio: Float32Array; quality: Quality; language: string }, report: Report,
): Promise<{ text: string; cues: Cue[] }> => call('transcribe', request, report);

export const removeBackground = (image: ImageData, quality: Quality, report: Report): Promise<{ data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }> =>
  call('removeBackground', { image: toPayload(image), quality }, report);

export const label = (image: ImageData, report: Report): Promise<{ label: string; score: number }[]> => call('label', toPayload(image), report);

export const describe = (image: ImageData, report: Report): Promise<string> => call('describe', toPayload(image), report);

/** With no messages, it only loads the model. */
export const speak = (messages: readonly ChatMessage[], report: Report): Promise<string> => call('speak', messages, report);

const toPayload = ({ data, width, height }: ImageData) => ({ data, width, height });
