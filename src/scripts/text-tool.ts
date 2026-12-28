import { copyText, describeError, find, toolRoot } from './dom';

/** Keeps the result up to date as the person types or changes a setting. */
export function setupTextTool(transform: (text: string, root: HTMLElement) => string): void {
  const root = toolRoot();
  const input = find<HTMLTextAreaElement>(root, '#input');
  const output = find<HTMLTextAreaElement>(root, '#output');
  const status = find<HTMLElement>(root, '.status');
  const copy = find<HTMLButtonElement>(root, '.copy');
  const update = (): void => {
    try {
      output.value = input.value.trim() ? transform(input.value, root) : '';
      status.textContent = '';
    } catch (error) {
      output.value = '';
      status.textContent = describeError(error);
    }
  };
  root.addEventListener('input', (event) => {
    if (event.target !== output) update();
  });
  root.querySelector('[data-again]')?.addEventListener('click', update);
  copy.addEventListener('click', () => void copyText(copy, output.value));
  update();
}

export const valueOf = (root: ParentNode, id: string): string => find<HTMLSelectElement>(root, `#${id}`).value;
export const isChecked = (root: ParentNode, id: string): boolean => find<HTMLInputElement>(root, `#${id}`).checked;
