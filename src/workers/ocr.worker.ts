import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import * as ort from 'onnxruntime-web/wasm';
import detUrl from '../assets/ocr/det.onnx?url';
import orientUrl from '../assets/ocr/orient.onnx?url';
import recUrl from '../assets/ocr/rec.onnx?url';
import vocabulary from '../assets/ocr/vocab.json';
import { grayFromRgba } from '../lib/ocr/gray';
import { createOcrModels } from '../lib/ocr/models';
import { planesFromRgba, readPage as readWithPaddle, type PaddleModels } from '../lib/ocr/paddle';
import { createPaddleModels } from '../lib/ocr/paddle-models';
import { readPage as readWithIndra, type OcrModels } from '../lib/ocr/read-page';
import { DownloadError, serve, type Report } from './protocol';

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error'; // The models cause harmless warnings.

/** Fixed versions, so a change on Hugging Face cannot change this site. */
const PADDLE = {
  orient: 'PP-LCNet_x1_0_doc_ori_onnx/resolve/7330ab7039123e46af2dc03154b9969aa412c61d',
  det: 'PP-OCRv6_small_det_onnx/resolve/28fe5895c24fd108c19eb3e8479f4ab385fbfc62',
  rec: 'PP-OCRv6_small_rec_onnx/resolve/b8f84f0b80c529de40b4fbb3544b84fa7233a513',
};
const CACHE = 'ocr-models';

async function fetchBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Keeps the file for next time. Some browsers refuse this in private windows, which must not stop the tool. */
async function fetchOnce(url: string): Promise<Uint8Array> {
  try {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(url);
    if (kept) return new Uint8Array(await kept.arrayBuffer());
    await cache.add(url);
    return new Uint8Array(await (await cache.match(url))!.arrayBuffer());
  } catch (error) {
    console.warn(error);
    return fetchBytes(url);
  }
}

async function loadIndra(): Promise<OcrModels> {
  const [det, rec, orient] = await Promise.all([detUrl, recUrl, orientUrl].map(fetchBytes));
  return createOcrModels(ort, { det: det!, rec: rec!, orient: orient! }, vocabulary);
}

async function loadPaddle(): Promise<PaddleModels> {
  const files = [PADDLE.orient, PADDLE.det, PADDLE.rec].map((path) => fetchOnce(`https://huggingface.co/PaddlePaddle/${path}/inference.onnx`));
  const [[orient, det, rec], { default: characters }] = await Promise.all([Promise.all(files), import('../assets/ocr/characters.json')]);
  return createPaddleModels(ort, { orient: orient!, det: det!, rec: rec! }, characters);
}

/** Loads once. After a failure the next call tries again. */
function once<T>(start: () => Promise<T>): () => Promise<T> {
  let loading: Promise<T> | null = null;
  return async () => {
    loading ??= start();
    try {
      return await loading;
    } catch (cause) {
      loading = null;
      throw new DownloadError(String(cause), { cause });
    }
  };
}
const indra = once(loadIndra);
const paddle = once(loadPaddle);

interface ReadRequest {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  quality: 'best' | 'small';
}

async function read({ data, width, height, quality }: ReadRequest, report: Report): Promise<string> {
  report('Loading the model…');
  const onLine = (done: number, total: number): void => report(`Reading line ${done} of ${total}`);
  if (quality === 'small') {
    const models = await indra();
    report('Finding text…');
    return readWithIndra(grayFromRgba(data, width, height), models, onLine);
  }
  const models = await paddle();
  report('Finding text…');
  return readWithPaddle(planesFromRgba(data, width, height), models, onLine);
}

serve({ read });
