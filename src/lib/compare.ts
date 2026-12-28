import { diffLines, diffWordsWithSpace, type Change } from 'diff';

export interface Part {
  text: string;
  isChanged: boolean;
}
/** One row of the side-by-side view. Null means that side has no such line. */
export interface Row {
  left: Part[] | null;
  right: Part[] | null;
}

const TIME_LIMIT_MS = 5000;
const toLines = (text: string): string[] => text.replace(/\n$/, '').split('\n');
const plain = (text: string, isChanged: boolean): Part[] => [{ text, isChanged }];

function pairLines(before: string, after: string): Row {
  const words = diffWordsWithSpace(before, after);
  return {
    left: words.filter((word) => !word.added).map(({ value, removed }) => ({ text: value, isChanged: Boolean(removed) })),
    right: words.filter((word) => !word.removed).map(({ value, added }) => ({ text: value, isChanged: Boolean(added) })),
  };
}

export function compareTexts(before: string, after: string, { ignoreCase = false, ignoreSpaces = false } = {}): Row[] {
  const [a, b] = [before, after].map((text) => `${text.replace(/\r\n?/g, '\n')}\n`) as [string, string];
  const options = { ignoreCase, ignoreWhitespace: ignoreSpaces, timeout: TIME_LIMIT_MS }; // The types leave out ignoreCase, but it works.
  const changes: Change[] | undefined = diffLines(a, b, options);
  if (!changes) throw new RangeError('These texts are too different and too long to compare. Try smaller parts.');
  const rows: Row[] = [];
  for (let i = 0; i < changes.length; i += 1) {
    const { value, added, removed } = changes[i]!;
    const lines = toLines(value);
    const next = changes[i + 1];
    if (removed && next?.added) {
      const others = toLines(next.value);
      for (let k = 0; k < Math.max(lines.length, others.length); k += 1) {
        const [left, right] = [lines[k], others[k]];
        if (left !== undefined && right !== undefined) rows.push(pairLines(left, right));
        else rows.push({ left: left === undefined ? null : plain(left, true), right: right === undefined ? null : plain(right, true) });
      }
      i += 1;
    } else {
      rows.push(...lines.map((line) => ({
        left: added ? null : plain(line, Boolean(removed)), right: removed ? null : plain(line, Boolean(added)),
      })));
    }
  }
  return rows;
}

export const isChangedRow = ({ left, right }: Row): boolean =>
  !left || !right || left.some((part) => part.isChanged) || right.some((part) => part.isChanged);
