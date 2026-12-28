/** Works out how to fit a video into a file size, and which part of it to keep. */
const MIN_VIDEO_BITRATE = 80_000;
const AUDIO_BITRATES = [128_000, 96_000, 64_000, 48_000] as const;
/** The part of the file taken by the container, and a margin because encoders overshoot. */
const USABLE = 0.94;
/** Below this many bits for each pixel of each frame, a smaller picture looks better than a full-size one. */
const MIN_BITS_PER_PIXEL = 0.045;
const HEIGHTS = [2160, 1440, 1080, 720, 540, 480, 360, 240] as const;

export interface Source {
  seconds: number;
  width: number;
  height: number;
  frameRate: number;
  hasAudio: boolean;
}
export interface Plan {
  videoBitrate: number;
  audioBitrate: number;
  /** Length of the shorter side in pixels. */
  side: number;
}

export function planForSize({ seconds, width, height, frameRate, hasAudio }: Source, targetBytes: number, maxSide = Infinity): Plan {
  const total = (targetBytes * 8 * USABLE) / seconds;
  const audioBitrate = hasAudio ? AUDIO_BITRATES.find((rate) => rate <= total * 0.2) ?? AUDIO_BITRATES.at(-1)! : 0;
  const videoBitrate = Math.floor(total - audioBitrate);
  if (videoBitrate < MIN_VIDEO_BITRATE) {
    const smallest = Math.ceil(((MIN_VIDEO_BITRATE + audioBitrate) * seconds) / 8 / USABLE / 100_000) / 10;
    throw new RangeError(`This video is too long for that size. Aim for ${smallest} MB or more, or keep a shorter part.`);
  }
  const shorter = Math.min(width, height);
  const limit = Math.min(shorter, maxSide);
  const isSharp = (side: number): boolean => videoBitrate / (width * height * (side / shorter) ** 2 * Math.min(frameRate, 30)) >= MIN_BITS_PER_PIXEL;
  const side = [limit, ...HEIGHTS.filter((option) => option < limit)].find(isSharp) ?? Math.min(limit, HEIGHTS.at(-1)!);
  return { videoBitrate, audioBitrate, side };
}

/** Encoders need even numbers. */
export function sizeFor(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.min(width, height));
  const even = (value: number): number => Math.max(2, Math.round((value * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

/** Accepts 75, 1:15 and 1:02:03.5. */
export function parseTime(text: string): number {
  if (!/^\s*(\d+:){0,2}\d+(\.\d+)?\s*$/.test(text)) throw new SyntaxError('Write times like 1:15 or 75.');
  return text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function formatTime(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const [h, m, s] = [Math.floor(tenths / 36_000), Math.floor(tenths / 600) % 60, (tenths % 600) / 10];
  const rest = s % 1 === 0 ? String(s) : s.toFixed(1);
  return `${h > 0 ? `${h}:${String(m).padStart(2, '0')}` : m}:${s < 10 ? '0' : ''}${rest}`;
}

export function checkRange(start: number, end: number, seconds: number): { start: number; end: number } {
  const last = Math.min(end, seconds);
  if (start >= last) throw new RangeError('The end must come after the start, inside the video.');
  return { start, end: last };
}
