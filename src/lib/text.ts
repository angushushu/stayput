export interface SortOptions {
  order: 'az' | 'za' | 'length' | 'reverse' | 'shuffle' | 'keep';
  isUnique: boolean;
  /** Trims spaces around each line and drops blank lines. */
  isTrimmed: boolean;
  ignoreCase: boolean;
}

function shuffled<T>(items: readonly T[]): T[] {
  return items.map((item) => ({ item, key: Math.random() })).sort((a, b) => a.key - b.key).map(({ item }) => item);
}

function orderLines(lines: readonly string[], { order, ignoreCase }: SortOptions): string[] {
  const { compare } = new Intl.Collator('en', { numeric: true, sensitivity: ignoreCase ? 'accent' : 'variant' });
  switch (order) {
    case 'az': return lines.toSorted(compare);
    case 'za': return lines.toSorted((a, b) => compare(b, a));
    case 'length': return lines.toSorted((a, b) => a.length - b.length || compare(a, b));
    case 'reverse': return lines.toReversed();
    case 'shuffle': return shuffled(lines);
    case 'keep': return [...lines];
  }
}

export function sortLines(text: string, options: SortOptions): string {
  const raw = text.split(/\r?\n/);
  const lines = options.isTrimmed ? raw.map((line) => line.trim()).filter(Boolean) : raw;
  const keyOf = (line: string): string => (options.ignoreCase ? line.toLowerCase() : line);
  const firstIndex = new Map(lines.map((line, i) => [keyOf(line), i] as const).toReversed());
  const kept = options.isUnique ? lines.filter((line, i) => firstIndex.get(keyOf(line)) === i) : lines;
  return orderLines(kept, options).join('\n');
}

const WORDS_PER_MINUTE = 230;

export function countText(text: string) {
  const count = (granularity: 'grapheme' | 'word' | 'sentence'): Intl.SegmentData[] =>
    [...new Intl.Segmenter('en', { granularity }).segment(text)];
  const words = count('word').filter((segment) => segment.isWordLike).length;
  const graphemes = count('grapheme');
  return {
    words,
    characters: graphemes.length,
    charactersNoSpaces: graphemes.filter(({ segment }) => segment.trim()).length,
    sentences: count('sentence').filter(({ segment }) => segment.trim()).length,
    paragraphs: text.split(/\n\s*\n/).filter((block) => block.trim()).length,
    lines: text === '' ? 0 : text.split('\n').length,
    readingMinutes: words / WORDS_PER_MINUTE,
  };
}

export type CaseStyle = 'upper' | 'lower' | 'title' | 'sentence' | 'camel' | 'snake' | 'kebab';

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

function identifierWords(line: string): string[] {
  return line
    .replace(/(\p{Ll}|\d)(\p{Lu})/gu, '$1 $2')
    .replace(/['’]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function changeCase(text: string, style: CaseStyle): string {
  const eachLine = (change: (line: string) => string): string => text.split('\n').map(change).join('\n');
  switch (style) {
    case 'upper': return text.toUpperCase();
    case 'lower': return text.toLowerCase();
    case 'title': return text.toLowerCase().replace(/\p{L}[\p{L}\p{N}'’]*/gu, capitalize);
    case 'sentence': return text.toLowerCase().replace(/(^|[.!?]\s+|\n\s*)(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());
    case 'camel': return eachLine((line) => identifierWords(line).map((word, i) => (i ? capitalize(word) : word)).join(''));
    case 'snake': return eachLine((line) => identifierWords(line).join('_'));
    case 'kebab': return eachLine((line) => identifierWords(line).join('-'));
  }
}

const PASSAGE_WORDS = 70;

/** Paragraphs, with long ones divided between sentences, so each piece is about one thing. */
export function splitPassages(text: string): string[] {
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  const countWords = (value: string): number => value.split(/\s+/).filter(Boolean).length;
  return text.split(/\n\s*\n/).flatMap((paragraph) => {
    const pieces: string[] = [];
    for (const { segment } of segmenter.segment(paragraph.trim())) {
      const joined = (pieces.at(-1) ?? '') + segment;
      if (pieces.length > 0 && countWords(joined) <= PASSAGE_WORDS) pieces[pieces.length - 1] = joined;
      else pieces.push(segment);
    }
    return pieces.map((piece) => piece.trim()).filter(Boolean);
  });
}
