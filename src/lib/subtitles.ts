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
