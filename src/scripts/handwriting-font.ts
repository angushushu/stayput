import { buildFont, CHARACTERS, cleanFontName, PEN_SIZE, type Letters } from '../lib/handwriting';
import type { Stroke } from '../lib/ink';
import { describeError, find, saveBlob, toolRoot } from './dom';
import { setupInkPad } from './ink-pad';

const STORE = 'handwriting-letters';
const PREVIEW_FONT = 'handwriting-preview';
const PREVIEW_DELAY_MS = 250;
const root = toolRoot();
const status = find<HTMLElement>(root, '.status');
const nameField = find<HTMLInputElement>(root, '#name');
const keys = [...root.querySelectorAll<HTMLButtonElement>('[data-letter]')];

function load(): Letters {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    return Object.fromEntries(Object.entries(saved as Letters).filter(([key, strokes]) => CHARACTERS.includes(key) && Array.isArray(strokes)));
  } catch {
    return {}; // A damaged or blocked store only means starting fresh.
  }
}

let letters = load();
let current = CHARACTERS.find((character) => !letters[character]?.length) ?? CHARACTERS[0]!;
let preview: FontFace | null = null;
let timer = 0;

/** The font is given to the page as data, so nothing is requested. */
async function updatePreview(): Promise<void> {
  if (preview) document.fonts.delete(preview);
  preview = null;
  if (!Object.values(letters).some((strokes) => strokes.length > 0)) return;
  try {
    preview = await new FontFace(PREVIEW_FONT, buildFont(nameField.value, letters)).load();
    document.fonts.add(preview);
  } catch (error) {
    status.textContent = describeError(error);
  }
}

const pad = setupInkPad(find<SVGSVGElement>(root, '#pad'), PEN_SIZE, (strokes) => change(strokes));

function change(strokes: readonly Stroke[]): void {
  letters = { ...letters, [current]: strokes.map((stroke) => stroke.map(([x, y, pressure]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, pressure] as const)) };
  try {
    localStorage.setItem(STORE, JSON.stringify(letters));
  } catch (error) {
    console.warn(error);
    status.textContent = 'This browser is not keeping your letters. Save the font before you close the page.';
  }
  renderKeys();
  clearTimeout(timer);
  timer = window.setTimeout(() => void updatePreview(), PREVIEW_DELAY_MS);
}

function renderKeys(): void {
  for (const key of keys) {
    const letter = key.dataset['letter']!;
    key.ariaPressed = String(letter === current);
    key.classList.toggle('done', Boolean(letters[letter]?.length));
  }
  const done = CHARACTERS.filter((character) => letters[character]?.length).length;
  find(root, '#prompt').textContent = `Draw ${current}  (${done} of ${CHARACTERS.length} done)`;
}

function choose(letter: string): void {
  current = letter;
  find(root, '#ghost').textContent = letter;
  pad.set(letters[letter] ?? []);
  renderKeys();
}

keys.forEach((key) => key.addEventListener('click', () => choose(key.dataset['letter']!)));
find(root, '#next').addEventListener('click', () => choose(CHARACTERS[(CHARACTERS.indexOf(current) + 1) % CHARACTERS.length]!));
const replace = (strokes: readonly Stroke[]): void => {
  pad.set(strokes);
  change(strokes);
};
find(root, '#undo').addEventListener('click', () => replace(pad.get().slice(0, -1)));
find(root, '#clear').addEventListener('click', () => replace([]));
find(root, '#restart').addEventListener('click', () => {
  if (!confirm('Delete every letter you drew?')) return;
  letters = {};
  localStorage.removeItem(STORE);
  choose(CHARACTERS[0]!);
  void updatePreview();
});
find(root, '#save').addEventListener('click', () => {
  try {
    const name = cleanFontName(nameField.value);
    saveBlob(new Blob([buildFont(name, letters)], { type: 'font/otf' }), `${name.replace(/\s+/g, '-')}.otf`);
    status.textContent = 'Saved. Open the file to install the font.';
  } catch (error) {
    status.textContent = describeError(error);
  }
});
choose(current);
void updatePreview();
