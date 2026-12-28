import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import opentype from 'opentype.js';

test('draws letters, keeps them, and saves a font', async ({ page }) => {
  page.on('console', (message) => { if (message.type() === 'error') throw new Error(message.text()); });
  await page.goto('/handwriting-font/');
  const draw = async (...points: [number, number][]): Promise<void> => {
    const pad = (await page.locator('#pad').boundingBox())!;
    const at = ([x, y]: [number, number]): [number, number] => [pad.x + (x / 400) * pad.width, pad.y + (y / 400) * pad.height];
    await page.mouse.move(...at(points[0]!));
    await page.mouse.down();
    for (const point of points.slice(1)) await page.mouse.move(...at(point), { steps: 8 });
    await page.mouse.up();
  };
  await draw([120, 290], [200, 90], [280, 290]);
  await draw([150, 220], [250, 220]);
  await page.getByRole('button', { name: 'Next letter' }).click();
  await expect(page.locator('#prompt')).toContainText('Draw B');
  await page.getByRole('button', { name: 'o', exact: true }).click();
  await draw([200, 170], [140, 230], [200, 290], [260, 230], [205, 170]);
  await page.reload();
  await expect(page.locator('#prompt')).toContainText('2 of');
  await page.getByLabel('Try it').fill('AoA oOo');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/handwriting.png' });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save font' }).click()]);
  expect(file.suggestedFilename()).toBe('My-Handwriting.otf');
  const bytes = await readFile(await file.path());
  const font = opentype.parse(new Uint8Array(bytes).buffer);
  expect(font.charToGlyphIndex('A')).toBeGreaterThan(0);
});
