import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import {
  AutoModel, AutoModelForImageTextToText, AutoProcessor, env, pipeline, RawImage,
  type AutomaticSpeechRecognitionPipeline, type BackgroundRemovalPipeline, type FeatureExtractionPipeline,
  type ImageClassificationPipeline, type PreTrainedModel, type Processor, type Tensor, type TextGenerationPipeline,
} from '@huggingface/transformers';
import type { ChatMessage } from '../lib/lighthouse';
import { wordsToCues, type Cue } from '../lib/subtitles';
import { DownloadError, serve, type Report } from './protocol';

env.allowLocalModels = false;
const { wasm } = env.backends.onnx;
if (wasm) {
  wasm.wasmPaths = { wasm: wasmUrl }; // Served by this site, not by a CDN.
  wasm.numThreads = 1; // More threads need special headers that GitHub Pages cannot send.
}

/**
 * Fixed versions, so a change to a model on Hugging Face cannot change this site.
 * The 8-bit (q8) version of the labels model gives nonsense answers, so that one uses fp16.
 */
const PIPELINES = {
  bestSpeech: ['automatic-speech-recognition', 'onnx-community/cohere-transcribe-2.0-nano-ONNX', '772ddbc4c50b683b944afd58dc48e1bbc9040797', 'q4f16', 'webgpu'],
  smallSpeech: ['automatic-speech-recognition', 'Xenova/whisper-base', '64da57285918e20ea79ea5c88eed7197933abaa8', 'q8', 'wasm'],
  bestMeaning: ['feature-extraction', 'onnx-community/embeddinggemma-2-ONNX', 'daa72c51243991dfcaf9f9137d2c573d8f7790c0', 'q4', 'webgpu'],
  smallMeaning: ['feature-extraction', 'Xenova/all-MiniLM-L6-v2', '751bff37182d3f1213fa05d7196b954e230abad9', 'q8', 'wasm'],
  smallCutout: ['background-removal', 'Xenova/modnet', 'fa2fa546052fba4c08921230a26cc69a333fca12', 'q8', 'wasm'],
  keeper: ['text-generation', 'LiquidAI/LFM2.5-1.2B-Instruct-ONNX', '10f72e70abf67ac0fd7ebf15bc5854726891d864', 'q4f16', 'webgpu'],
  smallLabels: ['image-classification', 'onnx-community/mobilenetv4_conv_small.e2400_r224_in1k', '3ba07f12712fa58fd6b3d661f9909c9e332c5005', 'fp16', 'wasm'],
} as const;
const CUTOUT = { model: 'ZhengPeng7/BiRefNet-V2_lite-DIS5K', revision: 'd7cd1a5619e74af544957590039dcc3268f68eab' };
const VISION = { model: 'onnx-community/LFM2.5-VL-450M-ONNX', revision: '24e63007ff1aaafbde27c89eb01a0513f4f61482' };

type Quality = 'best' | 'small';
const loaded = new Map<string, Promise<unknown>>();

async function load<T>(name: string, report: Report, start: (options: object) => Promise<unknown>): Promise<T> {
  report('Loading the model…');
  const loading = loaded.get(name) ?? start({
    progress_callback: (event: { status: string; progress: number; total: number }) => {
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

const loadPipeline = <T>(name: keyof typeof PIPELINES, report: Report): Promise<T> =>
  load<T>(name, report, (options) => {
    const [task, model, revision, dtype, device] = PIPELINES[name];
    return pipeline(task, model, { revision, dtype, device, ...options });
  });

const EMBED_BATCH = 8;

/** EmbeddingGemma was trained with a different opening for questions and for passages. */
const PROMPTS = { question: 'task: search result | query: ', passage: 'title: none | text: ' };

interface EmbedRequest {
  texts: string[];
  kind: keyof typeof PROMPTS;
  quality: Quality;
}

async function embed({ texts, kind, quality }: EmbedRequest, report: Report): Promise<number[][]> {
  const isBest = quality === 'best';
  const extract = await loadPipeline<FeatureExtractionPipeline>(isBest ? 'bestMeaning' : 'smallMeaning', report);
  const inputs = isBest ? texts.map((text) => PROMPTS[kind] + text) : texts;
  const vectors: number[][] = [];
  for (let i = 0; i < inputs.length; i += EMBED_BATCH) {
    report(`Reading ${Math.round((i / inputs.length) * 100)}%`);
    const output = await extract(inputs.slice(i, i + EMBED_BATCH), { pooling: 'mean', normalize: true });
    vectors.push(...(output.tolist() as number[][]));
  }
  return vectors;
}

interface SpeechRequest {
  audio: Float32Array;
  quality: Quality;
  /** Two-letter code, such as "en". */
  language: string;
}

interface SpeechOutput {
  text: string;
  chunks?: { timestamp: [number, number | null]; text: string }[];
}

async function transcribe({ audio, quality, language }: SpeechRequest, report: Report): Promise<{ text: string; cues: Cue[] }> {
  const isBest = quality === 'best';
  const recognize = await loadPipeline<AutomaticSpeechRecognitionPipeline>(isBest ? 'bestSpeech' : 'smallSpeech', report);
  report('Listening… This can take a while.');
  const output = await recognize(audio, isBest
    ? { language, return_timestamps: 'word' }
    : { language, task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
  const { text, chunks = [] } = (Array.isArray(output) ? output[0]! : output) as SpeechOutput;
  const cues = chunks.map(({ timestamp: [start, end], text: cue }) => ({ start, end, text: cue }));
  return { text: text.trim(), cues: isBest ? wordsToCues(cues) : cues };
}

interface ImageRequest {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const toRaw = ({ data, width, height }: ImageRequest): RawImage => new RawImage(data, width, height, 4);

interface Loaded {
  model: PreTrainedModel;
  processor: Processor;
}

async function cutWithBest(image: ImageRequest, report: Report): Promise<ImageRequest> {
  const { model: id, revision } = CUTOUT;
  const { model, processor } = await load<Loaded>('bestCutout', report, async (options) => {
    const [model, processor] = await Promise.all([
      AutoModel.from_pretrained(id, { revision, dtype: 'fp16', device: 'webgpu', ...options }), AutoProcessor.from_pretrained(id, { revision }),
    ]);
    return { model, processor };
  });
  report('Cutting out the subject…');
  const { pixel_values } = await processor(toRaw(image).rgb());
  const { output_image } = (await model({ input_image: pixel_values })) as { output_image: Tensor };
  const small = RawImage.fromTensor(output_image.slice(0).sigmoid().mul(255).round().to('uint8'));
  const mask = await small.resize(image.width, image.height);
  const data = new Uint8ClampedArray(image.data);
  for (let i = 0; i < mask.width * mask.height; i += 1) data[i * 4 + 3] = (data[i * 4 + 3]! * mask.data[i * mask.channels]!) / 255;
  return { data, width: image.width, height: image.height };
}

async function cutWithSmall(image: ImageRequest, report: Report): Promise<ImageRequest> {
  const remove = await loadPipeline<BackgroundRemovalPipeline>('smallCutout', report);
  report('Cutting out the person…');
  const output = await remove(toRaw(image));
  const { data, width, height } = (Array.isArray(output) ? output[0]! : output).rgba();
  return { data: new Uint8ClampedArray(data), width, height };
}

const removeBackground = ({ image, quality }: { image: ImageRequest; quality: Quality }, report: Report): Promise<ImageRequest> =>
  (quality === 'best' ? cutWithBest : cutWithSmall)(image, report);

async function label(image: ImageRequest, report: Report): Promise<{ label: string; score: number }[]> {
  const classify = await loadPipeline<ImageClassificationPipeline>('smallLabels', report);
  return (await classify(toRaw(image).rgb(), { top_k: 5 })) as { label: string; score: number }[];
}

const DESCRIBE = 'What is shown in this picture? Describe the main subject, its colors and the setting in two or three sentences.';
const VISION_SIDE = 512;
const MAX_WORDS = 120;

async function describe(image: ImageRequest, report: Report): Promise<string> {
  const { model: id, revision } = VISION;
  const { model, processor } = await load<Loaded>('vision', report, async (options) => {
    const [model, processor] = await Promise.all([
      AutoModelForImageTextToText.from_pretrained(id, {
        revision, device: 'webgpu', dtype: { embed_tokens: 'q4f16', decoder_model_merged: 'q4f16', vision_encoder: 'q4f16' }, ...options,
      }),
      AutoProcessor.from_pretrained(id, { revision }),
    ]);
    return { model, processor };
  });
  report('Looking at the picture…');
  const scale = Math.min(1, VISION_SIDE / Math.max(image.width, image.height));
  const picture = await toRaw(image).rgb().resize(Math.round(image.width * scale), Math.round(image.height * scale));
  const prompt = processor.apply_chat_template(
    [{ role: 'user', content: [{ type: 'image' }, { type: 'text', text: DESCRIBE }] }] as never, { add_generation_prompt: true });
  const inputs = await processor(picture, prompt, { add_special_tokens: false });
  const output = (await model.generate({ ...inputs, max_new_tokens: MAX_WORDS, do_sample: false })) as Tensor;
  const answer = output.slice(null, [inputs.input_ids.dims.at(-1), null]);
  const text = processor.batch_decode(answer, { skip_special_tokens: true })[0]!.trim();
  return text.replace(/(?<=[.!?])[^.!?]*$/, ''); // Drops a last sentence that was cut short.
}

const REPLY_TOKENS = 70;

/** With no messages, it only loads the model. */
async function speak(messages: ChatMessage[], report: Report): Promise<string> {
  const generate = await loadPipeline<TextGenerationPipeline>('keeper', report);
  if (messages.length === 0) return '';
  const output = await generate(messages as never, { max_new_tokens: REPLY_TOKENS, do_sample: true, temperature: 0.6, top_p: 0.9, repetition_penalty: 1.05, return_full_text: false } as never);
  const [{ generated_text: answer }] = output as unknown as [{ generated_text: string | ChatMessage[] }];
  return typeof answer === 'string' ? answer : answer.at(-1)!.content;
}

serve({ embed, transcribe, removeBackground, label, describe, speak });
