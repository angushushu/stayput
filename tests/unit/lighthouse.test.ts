import { describe, expect, test } from 'vitest';
import { act, actionsFor, ask, cleanReply, DEADLINE, keeperPrompt, START, suggestionsFor, timeOf, type State } from '../../src/lib/lighthouse';

/** Steps with a question mark are said to the keeper. */
const play = (steps: readonly string[], from: State = START): State =>
  steps.reduce((state, step) => (step.includes('?') ? ask(state, step) : act(state, step)).state, from);

const TO_KEY = ['go-tower', 'Who are you?', 'Who is the girl, Nora?', 'Where is the boathouse key?', 'go-cottage', 'matches', 'frame'];
const TO_LETTER = [...TO_KEY, 'go-shore', 'go-boathouse', 'shelves', 'go-shore', 'go-rocks', 'chest'];
const TO_LAMP = [...TO_LETTER, 'go-shore', 'go-tower', 'give', 'climb'];

describe('the story', () => {
  test('can be finished in time, and ends in peace', () => {
    const end = play([...TO_LAMP, 'fill', 'light']);
    expect(end.ending).toBe('peace');
    expect(end.minutes).toBeLessThan(DEADLINE - 20);
    expect(actionsFor(end)).toEqual([]);
  });
  test('ends with a wreck at midnight', () => {
    let state = START;
    let text = '';
    while (!state.ending) ({ state, text } = act(state, state.place === 'shore' ? 'go-cottage' : 'go-shore'));
    expect(state.ending).toBe('wreck');
    expect(text).toContain('Midnight');
    expect(timeOf(state)).toBe('12:00');
  });
  test('has a colder ending for those who never asked about Nora', () => {
    const ready: State = { ...START, place: 'lamp', items: ['matches', 'oil'], facts: ['gave', 'filled'] };
    expect(act(ready, 'light').state.ending).toBe('lit');
  });
  test('keeps every door shut until it is earned', () => {
    expect(act(START, 'go-boathouse').state.place).toBe('shore');
    expect(act(play(['go-tower']), 'climb').state.place).toBe('tower');
    expect(play(['go-rocks', 'chest']).items).toEqual([]);
    expect(play(['go-tower', 'Where is the key?']).facts).not.toContain('boathouse');
    expect(() => act(START, 'light')).toThrow();
    expect(() => act(play(['go-cottage']), 'frame')).toThrow();
  });
  test('needs both oil and matches at the lamp', () => {
    const top: State = { ...START, place: 'lamp', facts: ['gave'] };
    expect(act(top, 'light').text).toContain('without oil');
    expect(act({ ...top, facts: ['gave', 'filled'] }, 'light').text).toContain('nothing to light it with');
  });
  test('never gets stuck: every reachable moment has something to do', () => {
    const seen = new Set<string>();
    const queue: State[] = [START];
    let wins = 0;
    while (queue.length > 0) {
      const state = { ...queue.pop()!, minutes: 0 };
      const key = JSON.stringify([state.place, [...state.items].sort(), [...state.facts].sort(), state.ending]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (state.ending) { wins += 1; continue; }
      expect(actionsFor(state).length).toBeGreaterThan(0);
      queue.push(...actionsFor(state).map(({ id }) => act(state, id).state));
      if (state.place === 'tower') queue.push(...suggestionsFor(state).map((chip) => ask(state, chip).state));
    }
    expect(wins).toBeGreaterThan(0);
  });
});

describe('the keeper', () => {
  test('answers every suggestion with fixed words', () => {
    for (const facts of [[], ['name'], ['wreck']] as State['facts'][]) {
      const state = { ...START, facts };
      for (const chip of suggestionsFor(state)) expect(ask(state, chip).isFixed, chip).toBe(true);
    }
    expect(ask(START, 'do you like soup?').isFixed).toBe(false);
  });
  test('tells the AI his mood and only recent talk', () => {
    const talk = Array.from({ length: 10 }, (_, i) => ({ role: 'user' as const, content: `line ${i}` }));
    const prompt = keeperPrompt({ ...START, facts: ['nora'] }, talk, 'Hello');
    expect(prompt[0]!.content).toContain('softening');
    expect(prompt).toHaveLength(10);
    expect(prompt.at(-1)!.content).toBe('Hello');
    expect(keeperPrompt({ ...START, facts: ['gave'] }, [], 'x')[0]!.content).toContain('relieved');
    expect(keeperPrompt(START, [], 'x')[0]!.content).toContain('wary');
  });
  test('trims replies and rejects ones out of character', () => {
    expect(cleanReply('Elias: *sighs* Aye. It was cold. I miss her. And')).toBe('"Aye. It was cold."');
    expect(cleanReply('```python\nprint(1)```')).toBeNull();
    expect(cleanReply('As an AI language model, I cannot.')).toBeNull();
    expect(cleanReply('no end')).toBeNull();
  });
});
