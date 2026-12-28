import type * as Ort from 'onnxruntime-web/wasm';
import type { OcrModels } from './read-page';

type Runtime = Pick<typeof Ort, 'InferenceSession' | 'Tensor'>;

export async function createOcrModels(
  ort: Runtime,
  files: Readonly<Record<'orient' | 'det' | 'rec', Uint8Array>>,
  vocabulary: readonly string[],
): Promise<OcrModels> {
  const [orient, det, rec] = await Promise.all(
    [files.orient, files.det, files.rec].map((file) => ort.InferenceSession.create(file)),
  );
  const image = (ink: Float32Array, height: number, width: number) => new ort.Tensor('float32', ink, [1, 1, height, width]);
  return {
    vocabulary,
    orient: async (ink, side) => (await orient!.run({ x: image(ink, side, side) }))['p']!.data as Float32Array,
    detect: async (ink, width, height) => (await det!.run({ x: image(ink, height, width) }))['out']!.data as Float32Array,
    recognize: async (ink, height, width) => {
      const widths = new ort.Tensor('int64', BigInt64Array.from([BigInt(width)]), [1]);
      const output = await rec!.run({ x: image(ink, height, width), widths });
      return { ids: output['ids']!.data as BigInt64Array, logits: output['logits']!.data as Float32Array };
    },
  };
}
