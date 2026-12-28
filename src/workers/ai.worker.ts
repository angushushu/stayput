import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import {
  env, pipeline, RawImage,
  type AutomaticSpeechRecognitionPipeline, type BackgroundRemovalPipeline, type FeatureExtractionPipeline, type ImageClassificationPipeline,
} from '@huggingface/transformers';
import type { Cue } from '../lib/subtitles';
import { DownloadError, serve, type Report } from './protocol';

env.allowLocalModels = false;
const { wasm } = env.backends.onnx;
if (wasm) {
  wasm.wasmPaths = { wasm: wasmUrl }; // Served by this site, not by a CDN.
  wasm.numThreads = 1; // More threads need special headers that GitHub Pages cannot send.
}

/**
 * The 8-bit (q8) version of the labels model gives nonsense answers, so that one uses fp16.
 * Fixed versions, so a change to a model on Hugging Face cannot change this site.
 */
const MODELS = {
  meaning: ['feature-extraction', 'Xenova/all-MiniLM-L6-v2', '751bff37182d3f1213fa05d7196b954e230abad9'],
  fast: ['automatic-speech-recognition', 'onnx-community/whisper-tiny', 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7'],
  accurate: ['automatic-speech-recognition', 'Xenova/whisper-base', '64da57285918e20ea79ea5c88eed7197933abaa8'],
  portrait: ['background-removal', 'Xenova/modnet', 'fa2fa546052fba4c08921230a26cc69a333fca12'],
  labels: ['image-classification', 'onnx-community/mobilenetv4_conv_small.e2400_r224_in1k', '3ba07f12712fa58fd6b3d661f9909c9e332c5005'],
} as const;

type ModelName = keyof typeof MODELS;
const loaded = new Map<ModelName, Promise<unknown>>();

async function load<T>(name: ModelName, report: Report): Promise<T> {
  report('Loading the model…');
  const [task, model, revision] = MODELS[name];
  const existing = loaded.get(name);
  const loading = existing ?? pipeline(task, model, {
    revision, dtype: name === 'labels' ? 'fp16' : 'q8', device: 'wasm',
    progress_callback: (event) => {
      if (event.status !== 'progress_total') return;
      report(`Loading the model: ${Math.floor(event.progress)}% of ${Math.ceil(event.total / 1e6)} MB`);
    },
  });
  loaded.set(name, loading);
  try {
    return (await loading) as T;
  } catch (cause) {
    loaded.delete(name); // Lets the person try again.
    throw new DownloadError(String(cause), { cause });
  }
}

const EMBED_BATCH = 16;

async function embed({ texts }: { texts: string[] }, report: Report): Promise<number[][]> {
  const extract = await load<FeatureExtractionPipeline>('meaning', report);
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    report(`Reading ${Math.round((i / texts.length) * 100)}%`);
    const output = await extract(texts.slice(i, i + EMBED_BATCH), { pooling: 'mean', normalize: true });
    vectors.push(...(output.tolist() as number[][]));
  }
  return vectors;
}

interface SpeechRequest {
  audio: Float32Array;
  model: 'fast' | 'accurate';
  language: string;
}

interface SpeechOutput {
  text: string;
  chunks?: { timestamp: [number, number | null]; text: string }[];
}

async function transcribe({ audio, model, language }: SpeechRequest, report: Report): Promise<{ text: string; cues: Cue[] }> {
  const recognize = await load<AutomaticSpeechRecognitionPipeline>(model, report);
  report('Listening… This can take a while.');
  const output = await recognize(audio, {
    language, task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5,
  });
  const { text, chunks = [] } = (Array.isArray(output) ? output[0]! : output) as SpeechOutput;
  return {
    text: text.trim(),
    cues: chunks.map(({ timestamp: [start, end], text: cue }) => ({ start, end, text: cue })),
  };
}

interface ImageRequest {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const toRaw = ({ data, width, height }: ImageRequest): RawImage => new RawImage(data, width, height, 4);

async function removeBackground(image: ImageRequest, report: Report): Promise<ImageRequest> {
  const remove = await load<BackgroundRemovalPipeline>('portrait', report);
  report('Cutting out the person…');
  const output = await remove(toRaw(image));
  const { data, width, height } = (Array.isArray(output) ? output[0]! : output).rgba();
  return { data: new Uint8ClampedArray(data), width, height };
}

async function label(image: ImageRequest, report: Report): Promise<{ label: string; score: number }[]> {
  const classify = await load<ImageClassificationPipeline>('labels', report);
  return (await classify(toRaw(image).rgb(), { top_k: 5 })) as { label: string; score: number }[];
}

serve({ embed, transcribe, removeBackground, label });
