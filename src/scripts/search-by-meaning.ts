import { setupModelChoice, type Quality } from './model-choice';
import { rankByMeaning } from '../lib/search';
import { splitPassages } from '../lib/text';
import { embed } from './ai-client';
import { describeError, element, find, toolRoot, UserFacingError } from './dom';

const MAX_PASSAGES = 1000;
const RESULTS = 5;
const root = toolRoot();
const readQuality = setupModelChoice(root);
const text = find<HTMLTextAreaElement>(root, '#input');
const question = find<HTMLInputElement>(root, '#question');
const status = find<HTMLElement>(root, '.status');
const list = find<HTMLOListElement>(root, '.passages');
const button = find<HTMLButtonElement>(root, '.primary');
const EXAMPLE = {
  question: 'Can I leave before the year is over?',
  text: [
    'Rent of $1,450 is due on the first day of each month. A payment more than five days late adds a fee of $50.',
    'The tenant pays a deposit of one month of rent. It is returned within 30 days of moving out, less the cost of any damage.',
    'Either party may end this agreement early by giving 60 days of written notice.',
    'One cat or small dog is allowed. Other animals need written permission from the landlord.',
    'The landlord repairs the heating, plumbing and electrics. The tenant replaces light bulbs and keeps the drains clear.',
    'The landlord may enter the home for repairs after giving 24 hours of notice, except in an emergency.',
  ].join('\n\n'),
};
let index: { text: string; passages: string[]; vectors: number[][]; quality: Quality } | null = null;

const report = (message: string): void => { status.textContent = message; };

/** Reading the text is the slow part, so it is done once per text, not once per question. */
async function readText(quality: Quality): Promise<NonNullable<typeof index>> {
  if (index?.text === text.value && index.quality === quality) return index;
  const passages = splitPassages(text.value);
  if (passages.length === 0) throw new UserFacingError('Paste a text first.');
  if (passages.length > MAX_PASSAGES) throw new UserFacingError('This text is too long. Try up to about 50,000 words.');
  index = { text: text.value, passages, quality, vectors: await embed(passages, 'passage', quality, report) };
  return index;
}

find(root, '.example').addEventListener('click', () => {
  text.value = EXAMPLE.text;
  question.value = EXAMPLE.question;
  find<HTMLFormElement>(root, 'form').requestSubmit(button);
});

find(root, 'form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!question.value.trim()) return report('Write what you are looking for.');
  button.disabled = true;
  list.replaceChildren();
  try {
    const quality = await readQuality();
    const { passages, vectors } = await readText(quality);
    const [query] = await embed([question.value], 'question', quality, report);
    const best = rankByMeaning(query!, vectors).slice(0, RESULTS);
    list.replaceChildren(...best.map((hit) => element('li', { textContent: passages[hit.index]! })));
    report('Closest passages first');
  } catch (error) {
    report(describeError(error));
  } finally {
    button.disabled = false;
  }
});
