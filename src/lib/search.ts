export interface Searchable {
  name: string;
  summary: string;
  keywords: string;
}

const FILLER = new Set(['a', 'an', 'the', 'to', 'my', 'of', 'for', 'in', 'into', 'from', 'and', 'or', 'how', 'do', 'i', 'can', 'with', 'online', 'free', 'tool', 'make', 'me', 'on']);

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** True when one edit (add, drop, replace or swap) turns one word into the other. */
function isOneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  const [restA, restB] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  return (restA.length <= 1 && restB.length <= 1) || (restA.length === 2 && restA === [...restB].reverse().join(''));
}

function matchWord(query: string, word: string): number {
  if (word === query) return 1;
  if (query.length >= 2 && word.startsWith(query)) return 0.7;
  if (word.length >= 4 && query.startsWith(word)) return 0.6; // "compressing" finds "compress"
  return query.length >= 5 && isOneEditApart(query, word) ? 0.4 : 0;
}

const FIELDS = [['name', 3], ['keywords', 2], ['summary', 1]] as const;

function scoreTool(tool: Searchable, query: readonly string[]): number {
  const scores = query.map((term) =>
    Math.max(...FIELDS.map(([field, weight]) =>
      weight * Math.max(0, ...wordsOf(tool[field]).map((word) => matchWord(term, word))))));
  const matched = scores.filter((score) => score > 0).length;
  if (matched === 0 || matched < query.length / 2) return 0;
  const phrase = query.join(' ');
  const hasPhrase = phrase.includes(' ') && [tool.name, ...tool.keywords.split(',')].some((text) => wordsOf(text).filter((word) => !FILLER.has(word)).join(' ').includes(phrase));
  return (scores.reduce((sum, score) => sum + score, 0) * matched) / query.length + (hasPhrase ? 5 : 0);
}

/** Best match first. A blank query returns every tool in its usual order. */
export function searchTools<T extends Searchable>(input: string, tools: readonly T[]): T[] {
  const words = wordsOf(input);
  if (words.length === 0) return [...tools];
  const meaningful = words.filter((word) => !FILLER.has(word));
  const query = meaningful.length > 0 ? meaningful : words;
  return tools
    .map((tool) => ({ tool, score: scoreTool(tool, query) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ tool }) => tool);
}

/** Vectors must have length 1, so the dot product is the cosine similarity. */
export function rankByMeaning(query: readonly number[], vectors: readonly (readonly number[])[]): { index: number; score: number }[] {
  return vectors
    .map((vector, index) => ({ index, score: vector.reduce((sum, value, i) => sum + value * (query[i] ?? 0), 0) }))
    .sort((a, b) => b.score - a.score);
}
