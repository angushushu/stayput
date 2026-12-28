import { rankByMeaning } from '../lib/search';
import { splitPassages } from '../lib/text';
import { embed } from './ai-client';
import { describeError, element, find, toolRoot, UserFacingError } from './dom';

const MAX_PASSAGES = 1000;
const RESULTS = 5;
const root = toolRoot();
const text = find<HTMLTextAreaElement>(root, '#input');
const question = find<HTMLInputElement>(root, '#question');
const status = find<HTMLElement>(root, '.status');
const list = find<HTMLOListElement>(root, '.passages');
const button = find<HTMLButtonElement>(root, '.primary');
let index: { text: string; passages: string[]; vectors: number[][] } | null = null;

const report = (message: string): void => { status.textContent = message; };

/** Reading the text is the slow part, so it is done once per text, not once per question. */
async function readText(): Promise<NonNullable<typeof index>> {
  if (index?.text === text.value) return index;
  const passages = splitPassages(text.value);
  if (passages.length === 0) throw new UserFacingError('Paste a text first.');
  if (passages.length > MAX_PASSAGES) throw new UserFacingError('This text is too long. Try up to about 50,000 words.');
  index = { text: text.value, passages, vectors: await embed(passages, report) };
  return index;
}

find(root, 'form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!question.value.trim()) return report('Write what you are looking for.');
  button.disabled = true;
  list.replaceChildren();
  try {
    const { passages, vectors } = await readText();
    const [query] = await embed([question.value], report);
    const best = rankByMeaning(query!, vectors).slice(0, RESULTS);
    list.replaceChildren(...best.map((hit) => element('li', { textContent: passages[hit.index]! })));
    report('Closest passages first');
  } catch (error) {
    report(describeError(error));
  } finally {
    button.disabled = false;
  }
});
