import { redact, restore, type Kind } from '../lib/redact';
import { copyText, find, toolRoot } from './dom';

const root = toolRoot();
const area = (id: string): HTMLTextAreaElement => find(root, `#${id}`);
const boxes = [...root.querySelectorAll<HTMLInputElement>('[data-kind]')];
const status = find<HTMLElement>(root, '.status');

function update(): void {
  const { text, originals } = redact(area('input').value, {
    kinds: boxes.filter((box) => box.checked).map((box) => box.dataset['kind'] as Kind),
    words: area('words').value.split(','),
  });
  area('hidden').value = text;
  area('restored').value = restore(area('answer').value, originals);
  status.textContent = area('input').value.trim() ? `${originals.size} private details hidden. Check the text before you share it.` : '';
}

root.addEventListener('input', update);
for (const name of ['hidden', 'restored']) {
  const button = find<HTMLButtonElement>(root, `#copy-${name}`);
  button.addEventListener('click', () => void copyText(button, area(name).value));
}
update();
