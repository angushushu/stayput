import { expect, test } from 'vitest';
import { MODELS, modelsFor } from '../../src/data/models';
import { TOOLS } from '../../src/data/tools';

test('every AI tool names its model, and every model belongs to a tool', () => {
  for (const tool of TOOLS.filter(({ group }) => group === 'AI')) expect(modelsFor(tool.slug), tool.slug).not.toHaveLength(0);
  for (const model of MODELS) expect(TOOLS.map(({ slug }) => slug)).toContain(model.tool);
});

test('models have unique addresses and complete facts', () => {
  expect(new Set(MODELS.map(({ id }) => id)).size).toBe(MODELS.length);
  for (const model of MODELS) for (const [key, value] of Object.entries(model)) expect(value, `${model.id} ${key}`).not.toBe('');
});
