/** Swaps private details for labels such as [EMAIL_1], and back again. */
export const KINDS = ['KEY', 'EMAIL', 'CARD', 'IP', 'PHONE'] as const;
export type Kind = (typeof KINDS)[number];

const digitsOf = (text: string): string => text.replace(/\D/g, '');

/** Card numbers end in a check digit, which rules out most other long numbers. */
function isCardNumber(text: string): boolean {
  const sum = [...digitsOf(text)].reverse().reduce((total, digit, i) => {
    const value = Number(digit) * (i % 2 === 1 ? 2 : 1);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}

const looksLikeDate = (text: string): boolean => /^\d{4}[-./ ]\d{1,2}[-./ ]\d{1,2}|^\d{1,2}[-./ ]\d{1,2}[-./ ]\d{4}\b/.test(text);
const isPhone = (text: string): boolean => {
  const { length } = digitsOf(text);
  const hasShape = /^\+|^\(|[ .()-]/.test(text) || length === 11;
  return length >= 8 && length <= 15 && hasShape && !looksLikeDate(text);
};

interface Rule {
  kind: Kind;
  pattern: RegExp;
  isMatch?: (text: string) => boolean;
}

/** In order: once something is replaced, later rules do not see it. */
const RULES: readonly Rule[] = [
  { kind: 'KEY', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[^]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { kind: 'KEY', pattern: /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g },
  { kind: 'KEY', pattern: /\b(?:sk|pk|rk)[-_][\w-]{16,}|\bgh[pousr]_\w{20,}|\bgithub_pat_\w{20,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bAIza[\w-]{30,}|\bxox[abprs]-[\w-]{10,}|\bhf_\w{20,}|\bglpat-[\w-]{16,}/g },
  { kind: 'KEY', pattern: /(?<=\b[\w-]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key)["']?\s*[:=]\s*["']?)[^\s"',;[\]]{6,}/gi },
  { kind: 'KEY', pattern: /(?<=\bBearer\s)[\w.~+/-]{12,}=*/g },
  { kind: 'KEY', pattern: /(?<=:\/\/[^\s:/@]+:)[^\s@/]+(?=@)/g },
  { kind: 'EMAIL', pattern: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu },
  { kind: 'CARD', pattern: /\b\d(?:[ -]?\d){12,18}\b/g, isMatch: isCardNumber },
  { kind: 'IP', pattern: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
  { kind: 'PHONE', pattern: /(?<![\w.-])(?:\+|\()?\d(?:[ .()-]{0,2}\d){7,14}(?![\w-])/g, isMatch: isPhone },
];

export interface Redaction {
  text: string;
  /** From label to the original. */
  originals: ReadonlyMap<string, string>;
}

export function redact(text: string, { kinds = KINDS, words = [] }: { kinds?: readonly Kind[]; words?: readonly string[] } = {}): Redaction {
  const labels = new Map<string, string>();
  const originals = new Map<string, string>();
  const counts = new Map<string, number>();
  const labelFor = (kind: string, original: string): string => {
    const key = `${kind} ${original}`;
    const known = labels.get(key);
    if (known) return known;
    let label: string;
    do {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      label = `[${kind}_${counts.get(kind)}]`;
    } while (text.includes(label)); // The text may already contain a label like ours.
    labels.set(key, label);
    originals.set(label, original);
    return label;
  };
  const own = words.map((word) => word.trim()).filter(Boolean).sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const rules: { kind: string; pattern: RegExp; isMatch?: (text: string) => boolean }[] = [
    ...(own.length > 0 ? [{ kind: 'NAME', pattern: new RegExp(own.join('|'), 'giu') }] : []),
    ...RULES.filter(({ kind }) => kinds.includes(kind)),
  ];
  const result = rules.reduce((current, { kind, pattern, isMatch = () => true }) =>
    // Labels already in place are left alone.
    current.split(/(\[[A-Z]+_\d+\])/).map((piece, i) =>
      (i % 2 === 1 ? piece : piece.replace(pattern, (match) => (isMatch(match) ? labelFor(kind, match) : match)))).join(''), text);
  return { text: result, originals };
}

export const restore = (text: string, originals: ReadonlyMap<string, string>): string =>
  text.replace(/\[[A-Z]+_\d+\]/g, (label) => originals.get(label) ?? label);
