/**
 * The story of the lighthouse game. This code alone decides what happens, what the keeper knows and how it ends.
 * An AI model may only word his small talk, so it cannot break the plot.
 */
export type Place = 'shore' | 'cottage' | 'boathouse' | 'rocks' | 'tower' | 'lamp';
export type Item = 'matches' | 'key' | 'oil' | 'crowbar' | 'letter';
export type Fact = 'name' | 'nora' | 'wreck' | 'hint' | 'boathouse' | 'gave' | 'filled';
export type Ending = 'peace' | 'lit' | 'wreck';

export interface State {
  place: Place;
  items: readonly Item[];
  facts: readonly Fact[];
  /** Minutes since nine in the evening. The ship comes at midnight. */
  minutes: number;
  ending: Ending | null;
}
export interface Turn {
  state: State;
  text: string;
}

export const DEADLINE = 180;
const MOVE_MINUTES = 6;
const TALK_MINUTES = 3;
export const START: State = { place: 'shore', items: [], facts: [], minutes: 0, ending: null };

export const INTRO = 'The harbour has not seen the light on Gull Rock for three nights. Tonight the ferry Halcyon comes home through a storm with two hundred people aboard, and at midnight she will pass the reef. The boat that brought you has already gone back. You have three hours to light the lamp.';

const ENDINGS: Readonly<Record<Ending, string>> = {
  peace: 'The flame catches. The great lens turns, and a white beam goes out over the water. Far off, a ship\'s horn answers, and the Halcyon swings wide of the reef. Behind you someone lets out a long breath. "Nora would have liked you," says Elias Ward. When you turn round, the stairs are empty, and for the first time tonight the tower is warm.',
  lit: 'The flame catches. The great lens turns, and a white beam goes out over the water. Far off, a ship\'s horn answers, and the Halcyon swings wide of the reef. On the stairs the keeper nods once and goes back to his watch. You never learned what he lost, and he did not tell you.',
  wreck: 'Midnight. Through the wind comes a horn, close, much too close, and then a sound like a tree breaking. Lights go out one by one on the water. On the stairs a man\'s voice begins to count, and you know that he will not stop at thirty-one.',
};

interface Room {
  name: string;
  look: (state: State) => string;
  exits: readonly Place[];
}

const has = (state: State, item: Item): boolean => state.items.includes(item);
const knows = (state: State, fact: Fact): boolean => state.facts.includes(fact);

export const ROOMS: Readonly<Record<Place, Room>> = {
  shore: {
    name: 'The landing', exits: ['cottage', 'boathouse', 'rocks', 'tower'],
    look: () => 'Black water slaps the stones. A path climbs to the keeper\'s cottage and the tower. The boathouse crouches beside the slip, and beyond it the reef shows its teeth.',
  },
  cottage: {
    name: 'The cottage', exits: ['shore', 'tower'],
    look: (state) => `One room, cold for a hundred years. ${has(state, 'matches') ? '' : 'A tin of matches sits on the stove. '}A logbook lies open on the desk, and a framed photograph of a girl hangs above it.`,
  },
  boathouse: {
    name: 'The boathouse', exits: ['shore'],
    look: (state) => (has(state, 'oil') && has(state, 'crowbar') ? 'Ropes, rot and a boat with no bottom. There is nothing else to use here.' : 'Ropes, rot and a boat with no bottom. Something useful may still be on the shelves.'),
  },
  rocks: {
    name: 'The reef', exits: ['shore'],
    look: (state) => `The ribs of an old wreck stand up out of the foam. You can read half a name on the wood: MARIG. ${has(state, 'letter') || knows(state, 'gave') ? 'The captain\'s chest lies open.' : 'A captain\'s chest is wedged between two stones, its lid rusted shut.'}`,
  },
  tower: {
    name: 'The tower stairs', exits: ['shore', 'cottage'],
    look: (state) => (knows(state, 'gave')
      ? 'The keeper stands against the wall, the letter in his hand. The way up is open.'
      : 'The stairs wind up into the dark. On the ninth step sits a man in a wet coat, and you can see the wall through him. He does not move aside.'),
  },
  lamp: {
    name: 'The lamp room', exits: ['tower'],
    look: (state) => `Glass on every side, and the storm behind it. The great lamp is ${knows(state, 'filled') ? 'full of oil and waiting for a flame.' : 'dry.'}`,
  },
};

export const timeOf = ({ minutes }: State): string => {
  const total = 21 * 60 + Math.min(minutes, DEADLINE);
  return `${(Math.floor(total / 60) + 11) % 12 + 1}:${String(total % 60).padStart(2, '0')}`;
};
export const ITEM_NAMES: Readonly<Record<Item, string>> = { matches: 'matches', key: 'brass key', oil: 'lamp oil', crowbar: 'crowbar', letter: 'captain\'s letter' };

const take = (state: State, ...items: Item[]): State => ({ ...state, items: [...state.items, ...items.filter((item) => !has(state, item))] });
const learn = (state: State, ...facts: Fact[]): State => ({ ...state, facts: [...state.facts, ...facts.filter((fact) => !knows(state, fact))] });

function finish(state: State, minutes: number, text: string): Turn {
  const later = { ...state, minutes: state.minutes + minutes };
  if (later.ending) return { state: later, text: ENDINGS[later.ending] };
  if (later.minutes >= DEADLINE) return { state: { ...later, ending: 'wreck' }, text: `${text}\n\n${ENDINGS.wreck}` };
  return { state: later, text };
}

interface Rule {
  id: string;
  label: string;
  isOpen: (state: State) => boolean;
  run: (state: State) => Turn;
}
const at = (place: Place, isOpen: (state: State) => boolean = () => true) => (state: State): boolean => state.place === place && isOpen(state);

const RULES: readonly Rule[] = [
  { id: 'log', label: 'Read the logbook', isOpen: at('cottage'), run: (state) => ({
    state: learn(state, 'hint'),
    text: 'The last entry is from 9 November 1911, in a careful hand. "Fog since four. Lamp lit at five and burning well. E. Ward." The next page has been torn out. Below, in shaking letters: "They say it was dark. They say it was me."',
  }) },
  { id: 'photo', label: 'Look at the photograph', isOpen: at('cottage', (state) => !has(state, 'key')), run: (state) => ({
    state, text: knows(state, 'boathouse')
      ? 'A girl of about seven, waving from a boat. On the back of the frame a small door has been cut into the wood.'
      : 'A girl of about seven, waving from a boat. Under it someone has written "Nora". The frame is thicker than it needs to be, but it feels wrong to pull it apart without asking.',
  }) },
  { id: 'frame', label: 'Open the frame', isOpen: at('cottage', (state) => knows(state, 'boathouse') && !has(state, 'key')), run: (state) => ({
    state: take(state, 'key'), text: 'Behind the photograph, wrapped in a hair ribbon, is a brass key. You hang Nora back on her nail.',
  }) },
  { id: 'matches', label: 'Take the matches', isOpen: at('cottage', (state) => !has(state, 'matches')), run: (state) => ({
    state: take(state, 'matches'), text: 'The tin has kept them dry. Eleven matches.',
  }) },
  { id: 'shelves', label: 'Search the shelves', isOpen: at('boathouse', (state) => !has(state, 'oil')), run: (state) => ({
    state: take(state, 'oil', 'crowbar'), text: 'Behind the paint tins you find a sealed can of lamp oil, and a crowbar as long as your arm. You take both.',
  }) },
  { id: 'chest', label: 'Force the captain\'s chest', isOpen: at('rocks', (state) => !has(state, 'letter') && !knows(state, 'gave')), run: (state) => (has(state, 'crowbar')
    ? { state: take(state, 'letter'), text: 'The lid gives with a scream. Inside, in oilcloth, is a letter from the captain of the Marigold: "The light is bright and plain ahead, but the owners want us home tonight, so I am cutting inside the reef. If this goes badly the fault is mine and not the keeper\'s."' }
    : { state, text: 'The lid is rusted shut. You pull until your fingers bleed. You need something to lever it with.' }) },
  { id: 'give', label: 'Give the keeper the letter', isOpen: at('tower', (state) => has(state, 'letter')), run: (state) => ({
    state: learn({ ...state, items: state.items.filter((item) => item !== 'letter') }, 'gave', 'wreck'),
    text: 'He reads it once, and then again. "Bright and plain," he says. "He saw it. It was burning, and he saw it." For a long time there is only the wind. Then Elias Ward stands up and moves aside. "Go on. There is a ship out there."',
  }) },
  { id: 'climb', label: 'Climb to the lamp', isOpen: at('tower'), run: (state) => (knows(state, 'gave')
    ? { state: { ...state, place: 'lamp' }, text: ROOMS.lamp.look(state) }
    : { state, text: 'You take one step. The cold comes down the stairs like water, and you are back at the bottom without knowing how. "Nobody climbs," says the man on the ninth step. "That light has drowned enough people."' }) },
  { id: 'fill', label: 'Fill the lamp with oil', isOpen: at('lamp', (state) => has(state, 'oil') && !knows(state, 'filled')), run: (state) => ({
    state: learn(state, 'filled'), text: 'The oil runs in, gold and slow. The wick darkens as it drinks.',
  }) },
  { id: 'light', label: 'Light the lamp', isOpen: at('lamp'), run: (state) => {
    if (!knows(state, 'filled')) return { state, text: 'The wick is dry. It will not burn without oil.' };
    if (!has(state, 'matches')) return { state, text: 'The lamp is ready, but you have nothing to light it with.' };
    return { state: { ...state, ending: knows(state, 'nora') ? 'peace' : 'lit' }, text: '' };
  } },
];

export interface Action {
  id: string;
  label: string;
}

export function actionsFor(state: State): Action[] {
  if (state.ending) return [];
  const moves = ROOMS[state.place].exits.map((place) => ({ id: `go-${place}`, label: `Go to ${ROOMS[place].name.replace('The', 'the')}` }));
  return [...RULES.filter((rule) => rule.isOpen(state)).map(({ id, label }) => ({ id, label })), ...moves];
}

export function act(state: State, id: string): Turn {
  if (!actionsFor(state).some((action) => action.id === id)) throw new Error(`Not possible now: ${id}`);
  const rule = RULES.find((candidate) => candidate.id === id);
  if (rule) {
    const { state: next, text } = rule.run(state);
    return finish(next, MOVE_MINUTES, text);
  }
  const place = id.slice(3) as Place;
  if (place === 'boathouse' && !has(state, 'key')) return finish(state, MOVE_MINUTES, 'The boathouse is locked. The lock is brass, and somebody has kept it oiled.');
  const isOpening = place === 'boathouse' && !has(state, 'oil');
  const next = { ...state, place };
  return finish(next, MOVE_MINUTES, `${isOpening ? 'The brass key turns as if it had been used yesterday. ' : ''}${ROOMS[place].look(next)}`);
}

interface Topic {
  id: string;
  /** Shown as a suggestion. */
  chip: string;
  pattern: RegExp;
  isShown: (state: State) => boolean;
  answer: (state: State) => Turn;
}

const TOPICS: readonly Topic[] = [
  {
    id: 'key', chip: 'How do I get into the boathouse?', pattern: /\b(boat ?house|key|locked|unlock|oil)\b/i, isShown: (state) => !has(state, 'key') && knows(state, 'name'),
    answer: (state) => (knows(state, 'nora')
      ? { state: learn(state, 'boathouse'), text: 'You asked about her before you asked for the key. Most would not. It is behind her photograph, inside the frame. Put her back straight when you are done.' }
      : { state, text: 'I hid that key where I hid everything that mattered to me. You would have to know what that was.' }),
  },
  {
    id: 'nora', chip: 'Who is Nora?', pattern: /\b(nora|daughter|girl|child|kids?|children|family|wife|photo(?:graph)?|picture)\b/i, isShown: (state) => !knows(state, 'nora'),
    answer: (state) => ({ state: learn(state, 'nora'), text: 'My Nora. Seven years old. I sent her to the mainland for school, and she waved to me from the boat until I could not see her any more. Nobody has said her name here in a hundred years.' }),
  },
  {
    id: 'proof', chip: 'What would prove you did nothing wrong?', pattern: /\b(prove|proof|innocent|not your fault|chest|letter|captain)\b/i, isShown: (state) => knows(state, 'wreck') && !has(state, 'letter') && !knows(state, 'gave'),
    answer: (state) => ({ state, text: 'Only her captain knew what he saw that night, and he went down with her. If he wrote it down, it is out on the reef with the rest of him.' }),
  },
  {
    id: 'wreck', chip: 'What happened in 1911?', pattern: /\b(1911|marigold|wreck|ship|sank|sink|drown(?:ed)?|happened|blame|fault|accident|log ?book)\b/i, isShown: (state) => !knows(state, 'wreck'),
    answer: (state) => ({ state: learn(state, 'wreck'), text: 'The Marigold came in through the fog and went onto the reef. Thirty-one people. I lit the lamp. I would swear to it. But the inquiry said it was dark, and after a while I could not remember it any other way.' }),
  },
  {
    id: 'pass', chip: 'Please let me up to the lamp.', pattern: /\b(let me|move|pass|upstairs|climb|go up|step aside|out of (?:my|the) way|lamp|light|halcyon|ferry)\b/i, isShown: (state) => !knows(state, 'gave'),
    answer: (state) => ({ state, text: knows(state, 'gave') ? 'The way is open. Do not keep them waiting out there.' : 'No. That light failed the Marigold, and I will not have it fail anyone else. Show me it was burning that night, and I will move.' }),
  },
  {
    id: 'name', chip: 'Who are you?', pattern: /\b(who (?:are|r) (?:you|u)|your name|you called|keeper|elias|ward|ghost|dead)\b/i, isShown: (state) => !knows(state, 'name'),
    answer: (state) => ({ state: learn(state, 'name'), text: 'Elias Ward. I kept this light for nineteen years. I suppose I am still keeping it.' }),
  },
];

/** Said when he has no answer and no AI is there to find words for him. */
const SHRUGS = [
  'He looks past you at the door. "The wind says a good deal. I have stopped answering it."',
  '"I do not know about that. I know the sea and the lamp, and not much else."',
  'He says nothing. Water drips from his sleeve and never reaches the step.',
];

export const suggestionsFor = (state: State): string[] => TOPICS.filter((topic) => topic.isShown(state)).map((topic) => topic.chip);

export interface Answer extends Turn {
  /** True when the story needs exactly these words. False when an AI may answer instead. */
  isFixed: boolean;
}

export function ask(state: State, message: string): Answer {
  const topic = TOPICS.find(({ pattern }) => pattern.test(message));
  const { state: next, text } = topic ? topic.answer(state) : { state, text: SHRUGS[state.minutes % SHRUGS.length]! };
  return { ...finish(next, TALK_MINUTES, topic ? `"${text}"` : text), isFixed: Boolean(topic) };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
const MAX_MEMORY = 6;

export function keeperPrompt(state: State, history: readonly ChatMessage[], message: string): ChatMessage[] {
  const mood = knows(state, 'gave') ? 'relieved and gentle, because the visitor proved you were not to blame' : knows(state, 'nora') ? 'softening, because the visitor asked about your daughter' : 'wary of the visitor';
  return [
    { role: 'system', content: `You are Elias Ward, the ghost of a lighthouse keeper on Gull Rock, talking to a visitor on the tower stairs during a storm at night.
Facts: You kept the lamp for nineteen years. In 1911 the ship Marigold sank below your light and thirty-one people drowned. You had a daughter, Nora. You have been alone ever since. You know nothing about the world after 1911, and you have never heard of computers.
You are ${mood}.
Style: one or two short sentences, first person, plain and sad, like an old sailor. React to exactly what the visitor said. Never invent places, objects, tasks or directions. Never offer to help.` },
    { role: 'user', content: 'Nice weather tonight.' }, { role: 'assistant', content: 'You joke, with a sea like that. I have buried men who joked.' },
    ...history.slice(-MAX_MEMORY), { role: 'user', content: message },
  ];
}

/** Keeps at most two sentences, or returns null when the model fell out of its role. */
export function cleanReply(reply: string): string | null {
  const text = reply.replace(/^\s*(?:Elias(?: Ward)?\s*:)/i, '').replace(/\*[^*]*\*|\([^)]*\)/g, '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
  if (/```|https?:|\b(?:AI|assistant|language model|python|script|instructions)\b|[{}<>]/i.test(reply)) return null;
  const sentences = text.match(/[^.!?…]+[.!?…]+/g)?.slice(0, 2).join('').trim();
  return sentences ? `"${sentences}"` : null;
}
