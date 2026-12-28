import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';

async function makeForm(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman); // Not carried in the file, so the viewer must load its own.
  for (const turn of [0, 90]) {
    const page = pdf.addPage([400, 500]);
    page.setRotation(degrees(turn));
    page.drawText('Name: ____________   Date: ________', { x: 40, y: 430, size: 14, font });
  }
  return Buffer.from(await pdf.save());
}

/** Dark, yellow or other colour at a place on a page, given as parts of its size. */
const colorAt = (page: Page, sheet: number, x: number, y: number): Promise<number[]> =>
  page.locator('.sheet > canvas').nth(sheet).evaluate((node, [px, py]) => {
    const canvas = node as HTMLCanvasElement;
    return [...canvas.getContext('2d')!.getImageData(canvas.width * px!, canvas.height * py!, 1, 1).data];
  }, [x, y]);

async function clickSheet(page: Page, sheet: number, x: number, y: number): Promise<void> {
  // Brings the point to the middle of the window, clear of the toolbar.
  const point = await page.locator('.sheet').nth(sheet).evaluate((node, [px, py]) => {
    scrollBy(0, node.getBoundingClientRect().top + node.clientHeight * py! - innerHeight / 2);
    const area = node.getBoundingClientRect();
    return { x: area.left + area.width * px!, y: area.top + area.height * py! };
  }, [x, y]);
  await page.mouse.click(point.x, point.y);
}

test('signs, fills and highlights a PDF, also on a page turned sideways', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error' || message.text().startsWith('Warning:')) problems.push(message.text()); });
  await page.goto('/sign-pdf/');
  await page.locator('#files').setInputFiles({ name: 'form.pdf', mimeType: 'application/pdf', buffer: await makeForm() });
  await expect(page.locator('.sheet')).toHaveCount(2);

  await page.getByRole('button', { name: 'Signature', exact: true }).click();
  const pad = (await page.locator('#pad').boundingBox())!;
  await page.mouse.move(pad.x + 60, pad.y + 120);
  await page.mouse.down();
  for (let i = 0; i <= 40; i += 1) await page.mouse.move(pad.x + 60 + i * 9, pad.y + 110 + Math.sin(i / 2.2) * (55 - i));
  await page.mouse.up();
  await page.getByRole('button', { name: 'Use this signature' }).click();
  await clickSheet(page, 0, 0.3, 0.4);
  await expect(page.locator('.mark-ink')).toHaveCount(1);

  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await clickSheet(page, 0, 0.22, 0.135);
  await page.keyboard.type('Dana Lee');
  await clickSheet(page, 0, 0.22, 0.6);
  await page.keyboard.type('你好');
  await page.getByRole('button', { name: 'Tick' }).click();
  await clickSheet(page, 0, 0.7, 0.6);
  await page.getByRole('button', { name: 'Highlight' }).click();
  await clickSheet(page, 0, 0.6, 0.75);
  await clickSheet(page, 1, 0.7, 0.3);
  await page.keyboard.press('ArrowRight');

  await page.locator('.sheet').first().screenshot({ path: 'test-results/pdf-before.png' });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save PDF' }).click()]);
  expect(file.suggestedFilename()).toBe('form-signed.pdf');

  // Opening the saved file shows whether everything landed where it was put.
  await page.goto('/sign-pdf/');
  await page.locator('#files').setInputFiles({ name: 'signed.pdf', mimeType: 'application/pdf', buffer: await readFile(await file.path()) });
  await expect.poll(() => colorAt(page, 0, 0.6, 0.75)).toEqual([255, 230, 51, 255]);
  await page.locator('.sheet').nth(1).scrollIntoViewIfNeeded();
  await expect.poll(() => colorAt(page, 1, 0.7, 0.3)).toEqual([255, 230, 51, 255]);
  await page.locator('.sheet').first().screenshot({ path: 'test-results/pdf-after.png' });
  expect(problems).toEqual([]);
});

test('moves and deletes marks, and explains an empty save', async ({ page }) => {
  await page.goto('/sign-pdf/');
  await page.locator('#files').setInputFiles({ name: 'form.pdf', mimeType: 'application/pdf', buffer: await makeForm() });
  await page.getByRole('button', { name: 'Save PDF' }).click();
  await expect(page.locator('.status')).toHaveText('Add something to the page first.');
  await page.getByRole('button', { name: 'Tick' }).click();
  await clickSheet(page, 0, 0.5, 0.3);
  const mark = page.locator('.mark');
  const before = (await mark.boundingBox())!;
  await page.mouse.move(before.x + 5, before.y + 5);
  await page.mouse.down();
  await page.mouse.move(before.x + 85, before.y + 45, { steps: 4 });
  await page.mouse.up();
  const after = (await mark.boundingBox())!;
  expect(after.x - before.x).toBeCloseTo(80, 0);
  expect(after.y - before.y).toBeCloseTo(40, 0);
  await expect(mark).toHaveCount(1);
  await page.keyboard.press('Delete');
  await expect(mark).toHaveCount(0);
});
