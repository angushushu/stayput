/** Reads "1-3, 5, 9-" as page numbers, in the order written. An open end means "to the last page". */
export function parsePageRanges(input: string, pageCount: number): number[] {
  return input.split(',').flatMap((part) => {
    const match = /^\s*(\d+)\s*(?:(-)\s*(\d+)?)?\s*$/.exec(part);
    if (!match) throw new RangeError('Write pages like 1-3, 5, 9-');
    const from = Number(match[1]);
    const to = match[3] ? Number(match[3]) : match[2] ? pageCount : from;
    if (from < 1 || to > pageCount || from > to) {
      throw new RangeError(`"${part.trim()}" does not fit. This file has ${pageCount} page${pageCount === 1 ? '' : 's'}.`);
    }
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
}
