import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import * as ort from 'onnxruntime-web/wasm';
import detUrl from '../assets/ocr/det.onnx?url';
import orientUrl from '../assets/ocr/orient.onnx?url';
import recUrl from '../assets/ocr/rec.onnx?url';
import vocabulary from '../assets/ocr/vocab.json';
import type { Gray } from '../lib/ocr/gray';
import { createOcrModels } from '../lib/ocr/models';
import { readPage, type OcrModels } from '../lib/ocr/read-page';
import { DownloadError, serve, type Report } from './protocol';

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1;

async function fetchBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

let loading: Promise<OcrModels> | null = null;

async function loadModels(): Promise<OcrModels> {
  try {
    const [det, rec, orient] = await Promise.all([detUrl, recUrl, orientUrl].map(fetchBytes));
    return await createOcrModels(ort, { det: det!, rec: rec!, orient: orient! }, vocabulary);
  } catch (cause) {
    loading = null; // Lets the person try again.
    throw new DownloadError(String(cause), { cause });
  }
}

async function read(page: Gray, report: Report): Promise<string> {
  report('Loading the model…');
  loading ??= loadModels();
  const models = await loading;
  report('Finding text…');
  return readPage(page, models, (done, total) => report(`Reading line ${done} of ${total}`));
}

serve({ read });
