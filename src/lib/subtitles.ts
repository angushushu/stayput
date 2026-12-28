export interface Cue {
  start: number;
  /** Null when speech ran on past the end of the recording. */
  end: number | null;
  text: string;
}

const FALLBACK_SECONDS = 2;

function timestamp(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const pad = (value: number, width = 2): string => String(Math.floor(value)).padStart(width, '0');
  return `${pad(ms / 3_600_000)}:${pad((ms / 60_000) % 60)}:${pad((ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

export function toSrt(cues: readonly Cue[]): string {
  return cues
    .map(({ start, end, text }, i) => `${i + 1}\n${timestamp(start)} --> ${timestamp(end ?? start + FALLBACK_SECONDS)}\n${text.trim()}\n`)
    .join('\n');
}

const MAX_CUE_CHARACTERS = 80;
const MAX_CUE_SECONDS = 6;
const PAUSE_SECONDS = 0.8;

/** Groups single words into subtitles, breaking at sentence ends, pauses and a readable length. */
export function wordsToCues(words: readonly Cue[]): Cue[] {
  const cues: Cue[] = [];
  let isOpen = false;
  for (const word of words) {
    const last = cues.at(-1);
    const fits = last && isOpen
      && last.text.length + word.text.length <= MAX_CUE_CHARACTERS
      && (word.end ?? word.start) - last.start <= MAX_CUE_SECONDS
      && word.start - (last.end ?? last.start) < PAUSE_SECONDS;
    if (fits) cues[cues.length - 1] = { start: last.start, end: word.end, text: joinWords(last.text, word.text) };
    else cues.push({ ...word, text: word.text.trimStart() });
    isOpen = !/[.!?。！？]["'”’)]*\s*$/.test(word.text);
  }
  return cues;
}

/** Chinese and Japanese are written without spaces. */
const joinWords = (text: string, next: string): string =>
  /^\s|^[\u3000-\u9fff\uff00-\uffef]/.test(next) ? text + next : `${text} ${next}`;

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/;
const seconds = (text: string): number => {
  const [, h = '0', m, s, ms] = TIME.exec(text)!;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms!.padEnd(3, '0')) / 1000;
};

/** Reads SRT and WebVTT. */
export function parseSubtitles(text: string): Cue[] {
  const blocks = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/);
  const cues = blocks.flatMap((block): Cue[] => {
    const lines = block.split('\n').filter((line) => line.trim() !== '');
    const at = lines.findIndex((line) => line.includes('-->'));
    const [from, to] = lines[at]?.split('-->') ?? [];
    if (!from || !to || !TIME.test(from) || !TIME.test(to)) return [];
    return [{ start: seconds(from), end: seconds(to), text: lines.slice(at + 1).join('\n') }];
  });
  if (cues.length === 0) throw new SyntaxError('No subtitles were found. This tool reads SRT and VTT files.');
  return cues;
}

export function toVtt(cues: readonly Cue[]): string {
  return `WEBVTT\n\n${toSrt(cues).replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2')}`;
}

/** Stretches first, then moves. Subtitles that would end before the video starts are dropped. */
export function retime(cues: readonly Cue[], shift: number, speed = 1): Cue[] {
  const move = (time: number): number => Math.max(0, time * speed + shift);
  return cues.map((cue) => ({ ...cue, start: move(cue.start), end: move(cue.end ?? cue.start + FALLBACK_SECONDS) }))
    .filter((cue) => cue.end > 0);
}

/** Splits long subtitles at a space near the middle, sharing the time by length. */
export function splitLongCues(cues: readonly Cue[], limit: number): Cue[] {
  return cues.flatMap((cue): Cue[] => {
    const text = cue.text.replace(/\s*\n\s*/g, ' ').trim();
    if (text.length <= limit) return [cue];
    const middle = text.length / 2;
    const spaces = [...text.matchAll(/\s/g)].map((match) => match.index);
    const at = spaces.length > 0 ? spaces.reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best)) : Math.ceil(middle);
    const end = cue.end ?? cue.start + FALLBACK_SECONDS;
    const cut = cue.start + (end - cue.start) * (at / text.length);
    return splitLongCues([{ start: cue.start, end: cut, text: text.slice(0, at).trim() }, { start: cut, end, text: text.slice(at).trim() }], limit);
  });
}

/** Joins a subtitle that is on screen too briefly with the one after it, when they follow closely. */
export function mergeShortCues(cues: readonly Cue[], minSeconds: number): Cue[] {
  const merged: Cue[] = [];
  for (const cue of cues) {
    const last = merged.at(-1);
    const lastEnd = last ? last.end ?? last.start + FALLBACK_SECONDS : 0;
    if (last && lastEnd - last.start < minSeconds && cue.start - lastEnd < PAUSE_SECONDS) {
      merged[merged.length - 1] = { start: last.start, end: cue.end, text: joinWords(last.text.trimEnd(), cue.text.trimStart()) };
    } else merged.push(cue);
  }
  return merged;
}
