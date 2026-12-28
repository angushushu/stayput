/** Shared behaviour for tools that turn an ordered list of files into one result. */
import { acceptFiles, describeError, element, find } from './dom';

export function setupFileList(
  root: HTMLElement,
  run: (files: readonly File[]) => Promise<string>,
  { isMultiple = true, onChange = () => {} }: { isMultiple?: boolean; onChange?: (files: readonly File[]) => void } = {},
): void {
  const list = find<HTMLOListElement>(root, '.files');
  const button = find<HTMLButtonElement>(root, '.run');
  const status = find<HTMLElement>(root, '.status');
  let files: readonly File[] = [];

  const update = (next: readonly File[]): void => {
    files = next;
    button.disabled = files.length === 0;
    status.textContent = '';
    list.replaceChildren(...files.map(renderRow));
    onChange(files);
  };

  const renderRow = (file: File, index: number): HTMLLIElement => {
    const action = (label: string, text: string, isDisabled: boolean, onClick: () => void): HTMLButtonElement => {
      const node = element('button', { type: 'button', textContent: text, ariaLabel: `${label} ${file.name}`, disabled: isDisabled });
      node.addEventListener('click', onClick);
      return node;
    };
    const swap = (other: number): void => update(files.map((item, i) => (i === index ? files[other]! : i === other ? files[index]! : item)));
    const moves = isMultiple
      ? [action('Move up', '↑', index === 0, () => swap(index - 1)), action('Move down', '↓', index === files.length - 1, () => swap(index + 1))]
      : [];
    return element('li', {}, element('span', { textContent: file.name }), ...moves,
      action('Remove', '×', false, () => update(files.filter((_, i) => i !== index))));
  };

  acceptFiles(root, (added) => {
    if (added.length > 0) update(isMultiple ? [...files, ...added] : added.slice(0, 1));
  });
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Working…';
    try {
      status.textContent = await run(files);
    } catch (error) {
      status.textContent = describeError(error);
    } finally {
      button.disabled = files.length === 0;
    }
  });
}
