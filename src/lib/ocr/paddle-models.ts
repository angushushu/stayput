import type * as Ort from 'onnxruntime-web/wasm';
import type { PaddleModels } from './paddle';

type Runtime = Pick<typeof Ort, 'InferenceSession' | 'Tensor'>;

export async function createPaddleModels(
  ort: Runtime, files: Readonly<Record<'orient' | 'det' | 'rec', Uint8Array>>, characters: readonly string[],
): Promise<PaddleModels> {
  const [orient, detect, recognize] = await Promise.all([files.orient, files.det, files.rec].map(async (file) => {
    const session = await ort.InferenceSession.create(file, { logSeverityLevel: 3 });
    return async (input: Float32Array, width: number, height: number): Promise<Float32Array> => {
      const output = await session.run({ [session.inputNames[0]!]: new ort.Tensor('float32', input, [1, 3, height, width]) });
      return output[session.outputNames[0]!]!.data as Float32Array;
    };
  }));
  return { characters, orient: (input, side) => orient!(input, side, side), detect: detect!, recognize: recognize! };
}
