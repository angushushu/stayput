import { expect, test } from 'vitest';
import { TOOLS } from '../../src/data/tools';
import { rankByMeaning, searchTools } from '../../src/lib/search';

const first = (query: string) => searchTools(query, TOOLS)[0]?.slug;

test.each([
  ['compress', 'compress-image'], ['make photo smaller', 'compress-image'], ['gps', 'remove-exif'],
  ['png to jpg', 'convert-image'], ['webp', 'convert-image'], ['combine pdf', 'merge-pdf'], ['jpg to pdf', 'images-to-pdf'],
  ['ocr', 'image-to-text'], ['extract text from picture', 'image-to-text'], ['transcribe', 'speech-to-text'],
  ['cut out background', 'remove-background'], ['alphabetical', 'sort-lines'], ['remove duplicates', 'sort-lines'],
  ['quadratic', 'equation-solver'], ['solve for x', 'equation-solver'], ['pasword', 'password-generator'],
  ['word count', 'word-counter'], ['km to miles', 'unit-converter'], ['csv', 'csv-to-json'], ['beautify json', 'json-formatter'],
])('"%s" finds %s first', (query, slug) => {
  expect(first(query)).toBe(slug);
});

test('returns everything for a blank query and nothing for nonsense', () => {
  expect(searchTools('  ', TOOLS)).toHaveLength(TOOLS.length);
  expect(searchTools('qqqqzzzz', TOOLS)).toEqual([]);
});

test('every tool has a unique address, a page title and help text', () => {
  expect(new Set(TOOLS.map((tool) => tool.slug)).size).toBe(TOOLS.length);
  for (const tool of TOOLS) {
    expect(tool.title.length, tool.slug).toBeLessThanOrEqual(60);
    expect(tool.description.length, tool.slug).toBeLessThanOrEqual(160);
    expect(tool.help.length, tool.slug).toBeGreaterThanOrEqual(2);
  }
});

test('ranks by vector similarity', () => {
  expect(rankByMeaning([1, 0], [[0, 1], [1, 0], [0.7, 0.7]]).map((hit) => hit.index)).toEqual([1, 2, 0]);
});
