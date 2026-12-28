/** Runs the real models in the browser. */
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const LIMIT = { timeout: 150_000 };

async function choose(page: Page, name: string, mimeType: string, buffer: Buffer): Promise<void> {
  await page.locator('#files').setInputFiles({ name, mimeType, buffer });
}
const tryExample = (page: Page) => page.getByRole('button', { name: 'Try an example' }).click();

for (const quality of ['fast', 'accurate']) {
  test(`transcribes speech (${quality})`, async ({ page }) => {
    await page.goto('/speech-to-text/');
    await page.getByLabel('Quality').selectOption(quality);
    await choose(page, 'talk.wav', 'audio/wav', await readFile('tests/fixtures/speech.wav'));
    await expect(page.getByLabel('Text from talk.srt')).toHaveValue(/good morning.*meeting starts at (nine|9).*budget/i, LIMIT);
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Save subtitles' }).click()]);
    expect(await readFile(await file.path(), 'utf8')).toMatch(/^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\n/);
  });
}

test('transcribes a microphone recording', async ({ page }) => {
  await page.goto('/speech-to-text/');
  await page.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(page.getByText('Recording…')).toBeVisible();
  await page.waitForTimeout(7000); // The length of the test recording.
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByLabel('Text from Recording.srt')).toHaveValue(/meeting|budget/i, LIMIT);
});

test('cuts a person out of a photo', async ({ page }) => {
  await page.goto('/remove-background/');
  await tryExample(page);
  await expect(page.locator('.results img')).toBeVisible(LIMIT);
  const alpha = await page.locator('.results img').evaluate((image: HTMLImageElement) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const at = (x: number, y: number) => context.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data[3]!;
    return { corner: at(0.02, 0.02), middle: at(0.5, 0.6) };
  });
  expect(alpha.corner).toBeLessThan(30);
  expect(alpha.middle).toBeGreaterThan(220);
  await page.screenshot({ path: 'test-results/cutout.png' });
});

test('transcribes the example and plays the original', async ({ page }) => {
  await page.goto('/speech-to-text/');
  await tryExample(page);
  await expect(page.getByLabel('Text from speech.srt')).toHaveValue(/ask not what your country can do for you/i, LIMIT);
  expect(await page.locator('.results audio').evaluate((audio: HTMLAudioElement) => audio.duration)).toBeCloseTo(11, 0);
});

test('labels a picture', async ({ page }) => {
  await page.goto('/image-labels/');
  await tryExample(page);
  await expect(page.locator('.results')).toContainText(/tabby/i, LIMIT);
});

test('finds a passage and a tool by meaning', async ({ page }) => {
  await page.goto('/search-by-meaning/');
  await page.getByLabel('Your text').fill('Rent is paid on the first day of each month.\n\nEither party may end this agreement early by giving 30 days of notice.\n\nPets are not allowed in the building.');
  await page.getByLabel('What are you looking for?').fill('Can I cancel?');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.locator('.passages li').first()).toContainText('end this agreement early', LIMIT);

  await tryExample(page);
  await expect(page.locator('.passages li').first()).toContainText('60 days of written notice', LIMIT);

  await page.goto('/');
  await page.getByRole('searchbox').fill('dictaphone');
  await page.getByRole('button', { name: /Search by meaning/ }).click();
  await expect(page.locator('#results')).toContainText('Speech to text', LIMIT);
});
