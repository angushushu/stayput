import { TOOLS } from '../data/tools';
import { rankByMeaning, searchTools } from '../lib/search';
import { find } from './dom';

const MEANING_RESULTS = 4;
const input = find<HTMLInputElement>(document, '#search');
const groups = find<HTMLElement>(document, '#groups');
const results = find<HTMLUListElement>(document, '#results');
const empty = find<HTMLElement>(document, '#empty');
const smart = find<HTMLButtonElement>(document, '#smart');
const status = find<HTMLElement>(document, '#search-status');
const smartLabel = smart.textContent;

function show(slugs: readonly string[]): void {
  results.replaceChildren(...slugs.map((slug) => find(groups, `[data-slug="${slug}"]`).cloneNode(true)));
}

function update(): void {
  const isSearching = input.value.trim() !== '';
  const found = isSearching ? searchTools(input.value, TOOLS) : [];
  groups.hidden = isSearching;
  empty.hidden = !isSearching || found.length > 0;
  show(found.map((tool) => tool.slug));
  status.textContent = isSearching ? `${found.length} tools found` : '';
}

/** Only on request, because it downloads a model. */
async function searchByMeaning(): Promise<void> {
  const query = input.value;
  smart.disabled = true;
  try {
    const { embed } = await import('./ai-client');
    const texts = TOOLS.map((tool) => `${tool.name}. ${tool.summary} ${tool.keywords}`);
    const [first, ...vectors] = await embed([query, ...texts], 'passage', 'small', (message) => { smart.textContent = message; });
    if (input.value !== query) return;
    show(rankByMeaning(first!, vectors).slice(0, MEANING_RESULTS).map(({ index }) => TOOLS[index]!.slug));
    empty.hidden = true;
    status.textContent = 'Closest tools by meaning';
  } catch (error) {
    console.error(error);
    status.textContent = 'The model could not be loaded.';
  } finally {
    smart.disabled = false;
    smart.textContent = smartLabel;
  }
}

input.addEventListener('input', update);
smart.addEventListener('click', () => void searchByMeaning());
find(document, '#search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  results.querySelector('a')?.click();
});
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || document.activeElement === input) return;
  event.preventDefault();
  input.focus();
});
update(); // The browser may have kept what was typed before going to a tool and back.
