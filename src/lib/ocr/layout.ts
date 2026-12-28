/** Puts recognised lines into reading order. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface TextLine extends Box {
  text: string;
}

/** Real columns hold several wide lines on both sides; the price column of a receipt does not. */
const MIN_COLUMN_LINES = 4;
const MIN_COLUMN_SHARE = 0.25;

const widthOf = (lines: readonly TextLine[]): number =>
  Math.max(...lines.map((line) => line.x1)) - Math.min(...lines.map((line) => line.x0));

const median = (values: readonly number[]): number => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** Splits where a gap runs right through the group. Returns one part when there is no such gap. */
function splitAtGaps(lines: readonly TextLine[], low: 'x0' | 'y0', high: 'x1' | 'y1', minGap: number): TextLine[][] {
  const parts: TextLine[][] = [];
  let edge = -Infinity;
  for (const line of lines.toSorted((a, b) => a[low] - b[low])) {
    if (parts.length === 0 || line[low] - edge > minGap) parts.push([line]);
    else parts.at(-1)!.push(line);
    edge = Math.max(edge, line[high]);
  }
  return parts;
}

function isColumnLayout(columns: readonly TextLine[][], total: number): boolean {
  return columns.length > 1 && columns.every((column) =>
    column.length >= MIN_COLUMN_LINES && median(column.map((line) => line.x1 - line.x0)) > MIN_COLUMN_SHARE * total);
}

/** Joins pieces that sit side by side into one row of text. */
function toRows(lines: readonly TextLine[]): string[] {
  const rows: TextLine[][] = [];
  for (const line of lines.toSorted((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const last = rows.at(-1)?.[0];
    const middle = (line.y0 + line.y1) / 2;
    if (last && middle > last.y0 && middle < last.y1 && (last.y0 + last.y1) / 2 > line.y0) rows.at(-1)!.push(line);
    else rows.push([line]);
  }
  return rows.map((row) => row.toSorted((a, b) => a.x0 - b.x0).map((line) => line.text).join('  '));
}

export function layoutText(lines: readonly TextLine[]): string {
  if (lines.length === 0) return '';
  const height = median(lines.map((line) => line.y1 - line.y0));
  const columns = splitAtGaps(lines, 'x0', 'x1', height * 0.8);
  if (isColumnLayout(columns, widthOf(lines))) return columns.map(layoutText).join('\n\n');
  // A heading across both columns hides the gap between them, so also look inside each block.
  const blocks = splitAtGaps(lines, 'y0', 'y1', height * 0.9);
  if (blocks.length > 1) {
    const merged = mergeBlocks(blocks, height);
    if (merged.length > 1) return merged.map(layoutText).join('\n\n');
  }
  return toRows(lines).join('\n');
}

/** Keeps neighbouring blocks together when they are parts of the same columns. */
function mergeBlocks(blocks: readonly TextLine[][], height: number): TextLine[][] {
  const merged: TextLine[][] = [];
  for (const block of blocks) {
    const joined = [...(merged.at(-1) ?? []), ...block];
    const isSameColumns = merged.length > 0 && isColumnLayout(splitAtGaps(joined, 'x0', 'x1', height * 0.8), widthOf(joined));
    if (isSameColumns) merged[merged.length - 1] = joined;
    else merged.push(block);
  }
  return merged;
}
