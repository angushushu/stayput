import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';


test.beforeEach(({ page }) => {
  page.on('console', (message) => {
    if (message.type() === 'error') throw new Error(`Console error: ${message.text()}`);
  });
});

test('filters the home page by tag, also while searching', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Signing' }).click();
  await expect(page.locator('#groups li:visible')).toHaveCount(await page.locator('#groups li[data-tags*="Signing"]').count());
  await expect(page.getByRole('heading', { name: 'Everyday' })).toBeHidden();
  await page.getByRole('searchbox').fill('json');
  await expect(page.locator('#empty')).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.locator('#results li').first()).toContainText('JSON');
});

test('compares two texts', async ({ page }) => {
  await page.goto('/compare-text/');
  await page.getByLabel('Before').fill('Rent is $900.\nNo pets.');
  await page.getByLabel('After').fill('Rent is $950.\nNo pets.');
  await page.getByRole('button', { name: 'Compare' }).click();
  await expect(page.locator('.status')).toHaveText('1 of 2 lines differ.');
  await expect(page.locator('.diff .new mark')).toHaveText('950');
  await page.getByLabel('Show only changes').check();
  await expect(page.locator('.diff tbody tr')).toHaveCount(1);
});

test('hides details and restores them in the answer', async ({ page }) => {
  await page.goto('/hide-private-data/');
  await page.getByLabel('Names and other words').fill('Dana Lee');
  await page.getByLabel('1. Your text').fill('Dana Lee, dana@example.com');
  await expect(page.getByLabel('2. Safe')).toHaveValue('[NAME_1], [EMAIL_1]');
  await page.getByLabel('3. The answer').fill('Dear [NAME_1], I wrote to [EMAIL_1].');
  await expect(page.getByLabel('4. The answer')).toHaveValue('Dear Dana Lee, I wrote to dana@example.com.');
});

test('calculates dates', async ({ page }) => {
  await page.goto('/date-calculator/');
  await page.getByLabel('From').fill('2027-01-01');
  await page.getByLabel('To', { exact: true }).fill('2027-03-02');
  await expect(page.locator('#gap')).toHaveText('60 days\n42 workdays\n2 months, 1 day');
  await page.getByLabel('Start').fill('2026-12-28');
  await expect(page.locator('#result')).toHaveText('Wednesday, April 7, 2027');
});

test('finds the colors of a picture', async ({ page }) => {
  await page.goto('/color-palette/');
  await page.locator('#files').setInputFiles('src/assets/examples/cat.jpg');
  await expect(page.locator('.swatches li')).toHaveCount(6);
  await page.getByLabel('Colors').selectOption('3');
  await expect(page.locator('.swatches li')).toHaveCount(3);
  await page.screenshot({ path: 'test-results/palette.png' });
});

test('moves and converts subtitles', async ({ page }) => {
  await page.goto('/edit-subtitles/');
  await page.locator('#files').setInputFiles({ name: 'film.srt', mimeType: '', buffer: Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nHello\n') });
  await page.getByLabel('Move by seconds').fill('1.5');
  await page.getByLabel('Save as').selectOption('vtt');
  await expect(page.getByLabel('Text from film-edited.vtt')).toHaveValue(/^WEBVTT\n\n1\n00:00:02\.500 --> 00:00:03\.500\nHello/);
});

test('sends text through a code that opens as a link', async ({ page }) => {
  await page.goto('/send-to-phone/');
  await page.getByLabel('Text to send').fill('Gate code 4821 你好');
  await expect(page.locator('#code')).toBeVisible();
  const { toShareLink } = await import('../../src/lib/share-link');
  await page.goto('/privacy/');
  await page.goto(toShareLink(new URL('/send-to-phone/', page.url()).href, 'Gate code 4821 你好'));
  await expect(page.getByLabel('Text you received')).toHaveValue('Gate code 4821 你好');
  expect(page.url()).not.toContain('#');
});

test('saves a stamp with a clear background', async ({ page }) => {
  await page.goto('/make-stamp/');
  for (const shape of ['oblong', 'square', 'round']) {
    await page.getByLabel('Shape').selectOption(shape);
    if (shape === 'square') await page.getByLabel('Main text').fill('山田');
    await page.locator('.stamp').screenshot({ path: `test-results/stamp-${shape}.png` });
    await page.getByLabel('Main text').fill('APPROVED');
  }
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save PNG' }).click()]);
  expect((await readFile(await file.path())).subarray(1, 4).toString()).toBe('PNG');
  const corner = await page.locator('.stamp').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(3, 3, 1, 1).data[3]);
  expect(corner).toBe(0);
});
