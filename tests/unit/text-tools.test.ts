import { describe, expect, test } from 'vitest';
import { csvToJson, formatJson, jsonToCsv } from '../../src/lib/data';
import { parsePageRanges } from '../../src/lib/pages';
import { generatePassword } from '../../src/lib/password';
import { solve } from '../../src/lib/polynomial';
import { toSrt, wordsToCues } from '../../src/lib/subtitles';
import { changeCase, countText, sortLines, splitPassages } from '../../src/lib/text';
import { convertUnit } from '../../src/lib/units';

describe('sortLines', () => {
  const options = { order: 'az', isUnique: false, isTrimmed: true, ignoreCase: true } as const;
  test('sorts naturally, so 2 comes before 10', () => {
    expect(sortLines('item 10\nitem 2\nItem 1', options)).toBe('Item 1\nitem 2\nitem 10');
    expect(sortLines('a\nb', { ...options, order: 'za' })).toBe('b\na');
  });
  test('removes duplicates and blank lines, keeping order when asked', () => {
    expect(sortLines(' b \n\nB\na', { ...options, order: 'keep', isUnique: true })).toBe('b\na');
    expect(sortLines('b\nB', { ...options, order: 'keep', isUnique: true, ignoreCase: false })).toBe('b\nB');
  });
  test('sorts by length and reverses', () => {
    expect(sortLines('ccc\na\nbb', { ...options, order: 'length' })).toBe('a\nbb\nccc');
    expect(sortLines('1\n2', { ...options, order: 'reverse' })).toBe('2\n1');
  });
});

test('counts words, sentences and reading time', () => {
  expect(countText("It's a test. Is it? Yes!\n\nNew one")).toMatchObject({ words: 8, sentences: 4, paragraphs: 2 });
  expect(countText('')).toMatchObject({ words: 0, characters: 0, sentences: 0, paragraphs: 0, lines: 0 });
  expect(countText('👍🏽').characters).toBe(1);
});

test.each([
  ['upper', 'HELLO WORLD FOO'], ['lower', 'hello world foo'], ['title', 'Hello World Foo'],
  ['sentence', 'Hello world foo'], ['camel', 'helloWorldFoo'], ['snake', 'hello_world_foo'], ['kebab', 'hello-world-foo'],
] as const)('changes case to %s', (style, expected) => {
  expect(changeCase('hello World foo', style)).toBe(expected);
});

test('case changes keep apostrophes and split camelCase', () => {
  expect(changeCase("don't stop", 'title')).toBe("Don't Stop");
  expect(changeCase('myVarName\nother', 'snake')).toBe('my_var_name\nother');
});

describe('data conversion', () => {
  test('formats, minifies and reports JSON errors', () => {
    expect(formatJson('{"a":[1]}', 2)).toBe('{\n  "a": [\n    1\n  ]\n}');
    expect(formatJson('{ "a": 1 }', 0)).toBe('{"a":1}');
    expect(() => formatJson('{a}', 2)).toThrow(SyntaxError);
  });
  test('keeps big numbers exactly as written', () => {
    expect(formatJson('{"id":12345678901234567890,"p":1.0}', 0)).toBe('{"id":12345678901234567890,"p":1.0}');
  });
  test('converts CSV with quotes to JSON and back', () => {
    const csv = 'name,note\nAnn,"a, ""b"""';
    expect(JSON.parse(csvToJson(csv))).toEqual([{ name: 'Ann', note: 'a, "b"' }]);
    expect(jsonToCsv(csvToJson(csv))).toBe(csv);
  });
  test('includes columns that only some rows have, and nests as JSON', () => {
    expect(jsonToCsv('[{"a":1},{"b":{"c":2}}]')).toBe('a,b\n1,\n,"{""c"":2}"');
    expect(() => jsonToCsv('3')).toThrow(/list of objects/);
  });
});

test('reads page ranges', () => {
  expect(parsePageRanges('1-3, 5, 9-', 10)).toEqual([1, 2, 3, 5, 9, 10]);
  expect(parsePageRanges('3,1', 3)).toEqual([3, 1]);
  for (const bad of ['', '0', '4', '2-1', 'x', '1,,2']) expect(() => parsePageRanges(bad, 3), bad).toThrow(RangeError);
});

describe('solve', () => {
  const roots = (input: string) => solve(input).roots;
  test('solves linear and quadratic equations', () => {
    expect(roots('2x + 3 = 11')).toEqual(['4']);
    expect(roots('x^2 - 5x + 6 = 0')).toEqual(['2', '3']);
    expect(roots('(x+1)(x-1) = 0')).toEqual(['-1', '1']);
    expect(roots('-x^2 = -9')).toEqual(['-3', '3']);
    expect(roots('x²=2')).toEqual(['-1.414213562', '1.414213562']);
  });
  test('gives complex and repeated roots', () => {
    expect(roots('x^2 + 1 = 0')).toEqual(['-i', 'i']);
    expect(roots('(y-1)^3 = 0')).toEqual(['1']);
    expect(roots('x^3 - 6x^2 + 11x - 6 = 0')).toEqual(['1', '2', '3']);
    expect(roots('x^2 - 2x + 5 = 0')).toEqual(['1 - 2i', '1 + 2i']);
    expect(roots('x^5 = 32')[0]).toMatch(/^2$|^-1\.6/);
  });
  test('handles equations with no or endless answers, and plain sums', () => {
    expect(solve('x = x + 1')).toEqual({ kind: 'none', roots: [] });
    expect(solve('2(x+1) = 2x + 2')).toEqual({ kind: 'all', roots: [] });
    expect(solve('2 + 3 * 4^2 / 8')).toEqual({ kind: 'value', roots: ['8'] });
    expect(solve('0.1+0.2').roots).toEqual(['0.3']);
  });
  test.each(['', 'x + y = 1', '1/x = 2', 'x^', '(x', 'x^99 = 1', '1/0', 'x = 1 = 2', 'x^0.5 = 2'])('explains why "%s" cannot be solved', (input) => {
    expect(() => solve(input)).toThrow(SyntaxError);
  });
});

test('converts units, including temperature', () => {
  expect(convertUnit(1, 'mi', 'km')).toBeCloseTo(1.609344);
  expect(convertUnit(212, '°F', '°C')).toBeCloseTo(100);
  expect(convertUnit(0, '°C', 'K')).toBeCloseTo(273.15);
  expect(() => convertUnit(1, 'mi', 'kg')).toThrow(RangeError);
});

test('generates passwords with every chosen character type', () => {
  for (let i = 0; i < 50; i += 1) {
    expect(generatePassword(8, { hasDigits: true, hasSymbols: true })).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w]).{8}$/);
  }
  expect(generatePassword(40, { hasDigits: false, hasSymbols: false })).toMatch(/^[a-zA-Z]{40}$/);
});

test('writes subtitles', () => {
  expect(toSrt([{ start: 0, end: 2.5, text: ' Hi ' }, { start: 3661.25, end: null, text: 'End' }]))
    .toBe('1\n00:00:00,000 --> 00:00:02,500\nHi\n\n2\n01:01:01,250 --> 01:01:03,250\nEnd\n');
});

test('splits a text into passages without losing or cutting sentences', () => {
  const long = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} has seven words here.`).join(' ');
  const passages = splitPassages(`Short intro.\n\n${long}`);
  expect(passages[0]).toBe('Short intro.');
  expect(passages.length).toBeGreaterThan(3);
  expect(passages.every((passage) => passage.split(' ').length <= 80 && passage.endsWith('.'))).toBe(true);
  expect(passages.slice(1).join(' ')).toBe(long);
  expect(splitPassages(' \n ')).toEqual([]);
});

test('groups timed words into subtitles at sentence ends and pauses', () => {
  const word = (text: string, start: number) => ({ text, start, end: start + 0.3 });
  const cues = wordsToCues([word('Good', 0), word('morning.', 0.4), word('We', 1), word('start', 1.4), word('now', 4), word('你', 4.4), word('好', 4.8)]);
  expect(cues.map((cue) => cue.text)).toEqual(['Good morning.', 'We start', 'now你好']);
  expect(cues[0]).toMatchObject({ start: 0, end: 0.7 });
  const long = Array.from({ length: 40 }, (_, i) => word('word', i * 0.35));
  for (const cue of wordsToCues(long)) expect(cue.text.length).toBeLessThanOrEqual(85);
});
