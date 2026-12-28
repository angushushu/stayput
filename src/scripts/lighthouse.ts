import {
  act, actionsFor, ask, cleanReply, INTRO, ITEM_NAMES, keeperPrompt, ROOMS, START, suggestionsFor, timeOf,
  type ChatMessage, type State,
} from '../lib/lighthouse';
import { speak } from './ai-client';
import { describeError, element, find, toolRoot } from './dom';
import { hasFastGraphics } from './model-choice';

const root = toolRoot();
const story = find<HTMLElement>(root, '.story');
const actions = find<HTMLElement>(root, '#actions');
const conversation = find<HTMLElement>(root, '#conversation');
const say = find<HTMLInputElement>(root, '#say');
const status = find<HTMLElement>(root, '.status');
const wake = find<HTMLButtonElement>(root, '#wake');

let state: State = START;
let talk: readonly ChatMessage[] = [];
let isAwake = false;
let isBusy = false;
/** Rises with every new game, so a late answer cannot land in the next one. */
let game = 0;

function tell(text: string, className = ''): void {
  const line = element('p', { textContent: text, className });
  story.append(line);
  // From the top of the new text, so a long passage is read from its start.
  story.scrollTop = line.offsetTop - story.offsetTop - 12;
}

const choice = (label: string, onClick: () => void): HTMLButtonElement => {
  const button = element('button', { type: 'button', textContent: label, disabled: isBusy });
  button.addEventListener('click', onClick);
  return button;
};

function render(): void {
  find(root, '#clock').textContent = `${timeOf(state)} ${state.minutes >= 180 ? 'midnight' : 'at night'}, ${ROOMS[state.place].name.toLowerCase()}`;
  find(root, '#bag').textContent = state.items.length > 0 ? `You carry: ${state.items.map((item) => ITEM_NAMES[item]).join(', ')}` : 'You carry nothing';
  actions.replaceChildren(...actionsFor(state).map(({ id, label }) => choice(label, () => {
    const turn = act(state, id);
    state = turn.state;
    tell(label, 'you');
    tell(turn.text, state.ending ? 'end' : '');
    render();
  })));
  conversation.hidden = state.place !== 'tower' || state.ending !== null;
  find(root, '#chips').replaceChildren(...suggestionsFor(state).map((chip) => choice(chip, () => void talkToKeeper(chip))));
  find<HTMLButtonElement>(root, '.talk button').disabled = isBusy;
}

/** The AI's words, or null when it has none that fit. */
async function improvise(message: string): Promise<string | null> {
  try {
    return cleanReply(await speak(keeperPrompt(state, talk, message), () => {}));
  } catch (error) {
    status.textContent = describeError(error);
    isAwake = false;
    wake.hidden = false;
    return null;
  }
}

async function talkToKeeper(message: string): Promise<void> {
  if (isBusy) return;
  const [thisGame, answer] = [game, ask(state, message)];
  tell(message, 'you');
  let { text } = answer;
  if (isAwake && !answer.isFixed && !answer.state.ending) {
    isBusy = true;
    render();
    text = (await improvise(message)) ?? text;
    isBusy = false;
    if (thisGame !== game) return render();
  }
  state = answer.state;
  talk = [...talk, { role: 'user', content: message }, { role: 'assistant', content: text.replace(/^"|"$/g, '') }];
  tell(text, state.ending ? 'end' : '');
  render();
}

function restart(): void {
  game += 1;
  state = START;
  talk = [];
  story.replaceChildren();
  tell(INTRO);
  tell(ROOMS.shore.look(START));
  story.scrollTop = 0;
  render();
}

find<HTMLFormElement>(root, '.talk').addEventListener('submit', (event) => {
  event.preventDefault();
  const message = say.value.trim();
  if (!message || isBusy) return;
  say.value = '';
  void talkToKeeper(message);
});
wake.addEventListener('click', async () => {
  wake.disabled = true;
  try {
    await speak([], (message) => { status.textContent = message; });
    isAwake = true;
    wake.hidden = true;
    status.textContent = 'The keeper is awake. Find him on the tower stairs and say anything you like.';
  } catch (error) {
    status.textContent = describeError(error);
  } finally {
    wake.disabled = false;
  }
});
find(root, '#restart').addEventListener('click', restart);
restart();
void hasFastGraphics().then((isFast) => {
  wake.hidden = !isFast;
  if (!isFast) status.textContent = 'The AI needs a faster graphics chip than this device offers, so the keeper uses his written answers. The story is the same.';
});
