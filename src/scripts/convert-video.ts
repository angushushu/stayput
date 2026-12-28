import {
  ALL_FORMATS, BlobSource, BufferTarget, Conversion, ConversionCanceledError, Input, Mp4OutputFormat, Output,
  type ConversionAudioOptions, type ConversionVideoOptions,
} from 'mediabunny';
import { planForSize, sizeFor, type Source } from '../lib/video-plan';
import { UserFacingError } from './dom';

export interface VideoOptions {
  start: number;
  end: number;
  /** Length of the shorter side in pixels. */
  maxSide?: number;
  targetBytes?: number;
  isSilent: boolean;
}
export interface VideoInfo extends Source {
  input: Input;
}

const MAX_TRIES = 5;
/** When a file comes out this much too big, or is too big twice, the encoder cannot go lower at this picture size. */
const FAR_OVER = 1.15;
const SHRINK = 0.7;

export async function readVideo(file: File): Promise<VideoInfo> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const [video, audio] = [await input.getPrimaryVideoTrack().catch(() => null), await input.getPrimaryAudioTrack().catch(() => null)];
  if (!video) throw new UserFacingError('This browser could not read the file as a video.');
  const { averagePacketRate } = await video.computePacketStats(120);
  return {
    input, seconds: await input.computeDuration(), width: await video.getDisplayWidth(), height: await video.getDisplayHeight(),
    frameRate: averagePacketRate, hasAudio: audio !== null,
  };
}

async function convertOnce(info: VideoInfo, { start, end, isSilent }: VideoOptions, video: ConversionVideoOptions, audio: ConversionAudioOptions, report: (part: number) => void, signal: AbortSignal): Promise<ArrayBuffer> {
  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const conversion = await Conversion.init({
    input: info.input, output, tracks: 'primary', trim: { start, end }, video, audio: isSilent ? { discard: true } : audio, showWarnings: false,
  });
  const lost = conversion.discardedTracks.filter(({ reason }) => reason !== 'discarded_by_user');
  if (!conversion.isValid || lost.some(({ track }) => track.isVideoTrack())) throw new UserFacingError('This browser cannot convert this kind of video. Try the newest Chrome or Edge.');
  if (lost.length > 0) throw new UserFacingError('This browser cannot convert the sound in this video. Tick Remove sound to go on without it.');
  conversion.onProgress = report;
  const stop = (): void => void conversion.cancel();
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    await conversion.execute();
  } catch (error) {
    if (error instanceof ConversionCanceledError || signal.aborted) throw new UserFacingError('Stopped.', { cause: error });
    throw error;
  } finally {
    signal.removeEventListener('abort', stop);
  }
  return output.target.buffer!;
}

/** Encoders only roughly keep to a rate, so a file that comes out too big is made again with a lower one,
 * and with a smaller picture if it was far too big. */
export async function convertVideo(info: VideoInfo, options: VideoOptions, report: (message: string) => void, signal: AbortSignal): Promise<Blob> {
  const { maxSide = Infinity, targetBytes } = options;
  const show = (part: number): void => report(`Converting… ${Math.floor(part * 100)}%`);
  const toBlob = (buffer: ArrayBuffer): Blob => new Blob([buffer], { type: 'video/mp4' });
  if (!targetBytes) {
    const isSmaller = maxSide < Math.min(info.width, info.height);
    return toBlob(await convertOnce(info, options, isSmaller ? { ...sizeFor(info.width, info.height, maxSide), fit: 'fill' } : {}, {}, show, signal));
  }
  const source = { ...info, seconds: options.end - options.start, hasAudio: info.hasAudio && !options.isSilent };
  let [aim, side] = [targetBytes, maxSide];
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    const plan = planForSize(source, aim, side);
    const buffer = await convertOnce(info, options,
      { ...sizeFor(info.width, info.height, plan.side), fit: 'fill', bitrate: plan.videoBitrate, forceTranscode: true, ...(info.frameRate > 31 ? { frameRate: 30 } : {}) },
      { bitrate: plan.audioBitrate, forceTranscode: true }, show, signal);
    if (buffer.byteLength <= targetBytes) return toBlob(buffer);
    const excess = buffer.byteLength / targetBytes;
    if (excess > FAR_OVER || attempt > 0) side = Math.round(plan.side * SHRINK);
    else aim *= 0.95 / excess;
  }
  throw new UserFacingError('The video could not be made that small. Aim for a larger file or keep a shorter part.');
}
