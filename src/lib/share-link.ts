/** Text inside the part of a link after #. Browsers never send that part to a server. */
const PREFIX = '#t=';
/** Codes with more than this are hard for phone cameras to read. */
export const MAX_SHARE_BYTES = 1200;

export function toShareLink(page: string, text: string): string {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MAX_SHARE_BYTES) throw new RangeError(`This is too long for one code. Shorten it by about ${bytes.length - MAX_SHARE_BYTES} characters.`);
  const base64 = btoa(String.fromCharCode(...bytes));
  return `${page.split('#')[0]}${PREFIX}${base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

/** Null when the link holds no text. */
export function fromShareLink(link: string): string | null {
  const start = link.indexOf(PREFIX);
  if (start < 0) return null;
  try {
    const binary = atob(link.slice(start + PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  } catch {
    return null;
  }
}
