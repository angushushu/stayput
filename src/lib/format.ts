const EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
};

export const MIN_TARGET_KB = 5;
export const MAX_TARGET_KB = 20_000;

/** Rounds down so a file just under a limit never appears to be over it. */
const oneDecimal = (value: number): string => String(Math.floor(value * 10) / 10);

/** Decimal units: a file under 100 KB here also passes sites that count 1 KB as 1024 bytes. */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${oneDecimal(bytes / 1000)} KB`;
  return `${oneDecimal(bytes / 1_000_000)} MB`;
}

export function outputName(name: string, suffix: string, mime: string): string {
  const base = name.replace(/\.[^.]*$/, '') || 'image';
  return `${base}-${suffix}.${EXTENSIONS[mime] ?? 'bin'}`;
}

/** Returns bytes, or null when the input is not a size this tool can aim for. */
export function parseTargetKb(input: string): number | null {
  const kilobytes = input.trim() === '' ? NaN : Number(input);
  const isValid = kilobytes >= MIN_TARGET_KB && kilobytes <= MAX_TARGET_KB;
  return isValid ? Math.floor(kilobytes * 1000) : null;
}

export function decodeDataUrl(url: string): { type: string; bytes: Uint8Array<ArrayBuffer> } | null {
  const match = /^data:([^;,]+);base64,/.exec(url);
  if (!match) return null;
  return { type: match[1]!, bytes: Uint8Array.from(atob(url.slice(match[0].length)), (char) => char.charCodeAt(0)) };
}
