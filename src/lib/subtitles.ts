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
