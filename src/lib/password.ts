const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*-+=?';

/** Unbiased: values that would favour the first few characters are drawn again. */
function randomBelow(limit: number): number {
  const ceiling = Math.floor(2 ** 32 / limit) * limit;
  for (;;) {
    const value = crypto.getRandomValues(new Uint32Array(1))[0]!;
    if (value < ceiling) return value % limit;
  }
}

export function generatePassword(length: number, options: { hasDigits: boolean; hasSymbols: boolean }): string {
  const sets = [LOWER, LOWER.toUpperCase(), ...(options.hasDigits ? [DIGITS] : []), ...(options.hasSymbols ? [SYMBOLS] : [])];
  if (!Number.isInteger(length) || length < sets.length || length > 256) throw new RangeError('Choose a length from 4 to 256.');
  const all = sets.join('');
  for (;;) {
    const password = Array.from({ length }, () => all[randomBelow(all.length)]).join('');
    // Trying again keeps every valid password equally likely.
    if (sets.every((set) => [...password].some((char) => set.includes(char)))) return password;
  }
}
