import { compareTexts, isChangedRow, type Part } from '../lib/compare';
import { describeError, element, find, toolRoot } from './dom';

const root = toolRoot();
const area = (id: string): HTMLTextAreaElement => find(root, `#${id}`);
const isOn = (id: string): boolean => find<HTMLInputElement>(root, `#${id}`).checked;
const status = find<HTMLElement>(root, '.status');
const table = find<HTMLTableElement>(root, '.diff');
let hasResult = false;

function renderCell(parts: Part[] | null, changed: string): HTMLTableCellElement {
  if (!parts) return element('td', { className: 'none' });
  const cell = element('td', {}, ...parts.map(({ text, isChanged }) => (isChanged ? element('mark', { textContent: text }) : new Text(text))));
  if (parts.some((part) => part.isChanged)) cell.className = changed;
  return cell;
}

function compare(): void {
  try {
    const rows = compareTexts(area('before').value, area('after').value, { ignoreCase: isOn('case'), ignoreSpaces: isOn('spaces') });
    const changed = rows.filter(isChangedRow);
    status.textContent = changed.length === 0 ? 'No differences.' : `${changed.length} of ${rows.length} lines differ.`;
    find(table, 'tbody').replaceChildren(...(isOn('only') ? changed : rows).map(({ left, right }) =>
      element('tr', {}, renderCell(left, 'gone'), renderCell(right, 'new'))));
    table.hidden = changed.length === 0;
    hasResult = true;
  } catch (error) {
    table.hidden = true;
    status.textContent = describeError(error);
  }
}

find(root, '#compare').addEventListener('click', compare);
find(root, '.settings').addEventListener('change', () => { if (hasResult) compare(); });
