import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { TOOLS } from '../../src/data/tools';
import { stripMetadata } from '../../src/lib/metadata';
import { contains, exifSegment, join, sampleTiff } from '../helpers';

/** A real, noisy (hard to compress) image made by the browser. */
async function makeImage(page: Page, type: string, width = 800, height = 600): Promise<Uint8Array> {
  const base64 = await page.evaluate(async ([mime, w, h]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const context = canvas.getContext('2d')!;
    const pixels = context.createImageData(w, h);
    for (let i = 0; i < pixels.data.length; i += 1) pixels.data[i] = i % 4 === 3 ? 255 : (i * 7919 + (i >> 5) * 31) % 256;
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL(mime, 0.95).split(',')[1]!;
  }, [type, width, height] as const);
  return Buffer.from(base64, 'base64');
}

const withExif = (image: Uint8Array): Uint8Array =>
  join(image.subarray(0, 2), exifSegment(sampleTiff({ orientation: 6 })), image.subarray(2));

async function choose(page: Page, name: string, mimeType: string, bytes: Uint8Array): Promise<void> {
  await page.locator('#files').setInputFiles({ name, mimeType, buffer: Buffer.from(bytes) });
}

async function download(page: Page): Promise<{ name: string; bytes: Uint8Array }> {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download' }).click()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test.beforeEach(({ page }) => {
  page.on('console', (message) => {
    if (message.type() === 'error') throw new Error(`Console error: ${message.text()}`);
  });
});

test('shows and removes location, and keeps a rotated photo upright', async ({ page }) => {
  await page.goto('/remove-exif/');
  await choose(page, 'trip.jpg', 'image/jpeg', withExif(await makeImage(page, 'image/jpeg', 80, 40)));
  await expect(page.getByText('Location: 40.50000, -73.75000')).toBeVisible();
  await expect(page.getByText('Camera: Acme Cam9')).toBeVisible();

  const { name, bytes } = await download(page);
  expect(name).toBe('trip-clean.jpg');
  expect(contains(bytes, 'Acme')).toBe(false);
  expect(stripMetadata(bytes).removed).toEqual([]);
  const size = await page.locator('.results img').evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  expect(size).toEqual([40, 80]);
});

test('compresses under the target and redoes the work when the target changes', async ({ page }) => {
  await page.goto('/compress-image/');
  await choose(page, 'big.png', 'image/png', await makeImage(page, 'image/png'));
  await expect(page.getByText('1 of 1 ready.')).toBeVisible({ timeout: 3_000 });
  const first = await download(page);
  expect(first.name).toBe('big-compressed.jpg');
  expect(first.bytes.length).toBeLessThanOrEqual(100_000);
  expect(first.bytes.length).toBeGreaterThan(70_000);

  await page.getByRole('button', { name: '50', exact: true }).click();
  await expect(page.getByText('1 of 1 ready.')).toBeVisible({ timeout: 3_000 });
  expect((await download(page)).bytes.length).toBeLessThanOrEqual(50_000);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('.results li')).toHaveCount(0);
});

test('saves WebP', async ({ page }) => {
  await page.goto('/compress-image/');
  await page.getByLabel('Save as').selectOption({ label: 'WebP' });
  await choose(page, 'a.jpg', 'image/jpeg', await makeImage(page, 'image/jpeg', 600, 400));
  await expect(page.getByText('1 of 1 ready.')).toBeVisible({ timeout: 3_000 });
  expect(stripMetadata((await download(page)).bytes).mime).toBe('image/webp');
});

test('explains problems in plain words', async ({ page }) => {
  await page.goto('/remove-exif/');
  await choose(page, 'notes.jpg', 'image/jpeg', new TextEncoder().encode('hello there'));
  await expect(page.getByText('This file is not a JPEG, PNG or WebP image.')).toBeVisible();

  await page.goto('/compress-image/');
  await page.getByLabel('Largest size in KB').fill('0');
  await choose(page, 'a.jpg', 'image/jpeg', await makeImage(page, 'image/jpeg', 60, 60));
  await expect(page.getByText('Enter a target from 5 to 20000 KB.')).toBeVisible();
});

test('works offline and the browser blocks outgoing requests', async ({ page, context }) => {
  await page.goto('/remove-exif/');
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(policy).toContain("connect-src 'none'");
  const image = await makeImage(page, 'image/jpeg', 60, 60);
  await context.setOffline(true);
  await choose(page, 'a.jpg', 'image/jpeg', withExif(image));
  await expect(page.getByText('1 of 1 ready.')).toBeVisible();
});

test('converts to PNG and limits the width', async ({ page }) => {
  await page.goto('/convert-image/');
  await page.getByLabel('Save as').selectOption({ label: 'PNG' });
  await page.getByLabel('Largest width').fill('50');
  await page.keyboard.press('Tab'); // Leaving the box applies it, as opening the file picker does.
  await choose(page, 'a.jpg', 'image/jpeg', await makeImage(page, 'image/jpeg', 200, 100));
  await expect(page.getByText('50 × 25 pixels')).toBeVisible();
  expect((await download(page)).name).toBe('a-converted.png');
});

async function makePdf(widths: number[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  widths.forEach((width) => pdf.addPage([width, 100]));
  return pdf.save();
}

async function savedPdf(page: Page, button: string): Promise<number[]> {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return (await PDFDocument.load(await readFile(await file.path()))).getPages().map((sheet) => Math.round(sheet.getWidth()));
}

test('merges PDFs in the chosen order', async ({ page }) => {
  await page.goto('/merge-pdf/');
  await choose(page, 'one.pdf', 'application/pdf', await makePdf([101, 102]));
  await choose(page, 'two.pdf', 'application/pdf', await makePdf([201]));
  await page.getByRole('button', { name: 'Move up two.pdf' }).click();
  expect(await savedPdf(page, 'Merge')).toEqual([201, 101, 102]);
});

test('splits a PDF and explains a wrong page number', async ({ page }) => {
  await page.goto('/split-pdf/');
  await choose(page, 'doc.pdf', 'application/pdf', await makePdf([101, 102, 103]));
  await expect(page.getByText('This file has 3 pages.')).toBeVisible();
  await page.getByLabel('Pages to keep').fill('9');
  await page.getByRole('button', { name: 'Save pages' }).click();
  await expect(page.getByText('"9" does not fit')).toBeVisible();
  await page.getByLabel('Pages to keep').fill('3, 1');
  expect(await savedPdf(page, 'Save pages')).toEqual([103, 101]);
});

test('puts images into a PDF', async ({ page }) => {
  await page.goto('/images-to-pdf/');
  await choose(page, 'wide.png', 'image/png', await makeImage(page, 'image/png', 200, 100));
  await choose(page, 'turned.jpg', 'image/jpeg', withExif(await makeImage(page, 'image/jpeg', 200, 100)));
  expect(await savedPdf(page, 'Make PDF')).toEqual([842, 595]);
});

test('text tools update as you type', async ({ page }) => {
  await page.goto('/sort-lines/');
  await page.getByLabel('Your list').fill('b\na\nb');
  await page.getByLabel('Remove duplicates').check();
  await expect(page.getByLabel('Result')).toHaveValue('a\nb');
  await page.goto('/change-case/');
  await page.getByLabel('Your text').fill('hello world');
  await page.getByLabel('Change to').selectOption('snake');
  await expect(page.getByLabel('Result')).toHaveValue('hello_world');
  await page.goto('/json-formatter/');
  await page.getByLabel('Your JSON').fill('{a}');
  await expect(page.getByRole('status')).toContainText('JSON');
  await page.goto('/csv-to-json/');
  await page.getByLabel('Your data').fill('n\n1');
  await expect(page.getByLabel('Result')).toHaveValue(/"n": "1"/);
  await page.goto('/word-counter/');
  await page.getByLabel('Your text').fill('one two three');
  await expect(page.locator('#words')).toHaveText('3');
});

test('everyday tools work', async ({ page }) => {
  await page.goto('/equation-solver/');
  await expect(page.locator('#answer')).toHaveText('x = 2\nx = 3', { useInnerText: true });
  await page.goto('/unit-converter/');
  await page.getByLabel('Unit').selectOption('km');
  await expect(page.locator('#converted')).toContainText('0.62137119');
  await page.goto('/password-generator/');
  await expect(page.locator('#password')).toHaveText(/^\S{20}$/);
  await page.goto('/qr-code/');
  await page.getByLabel('Type').selectOption('wifi');
  await expect(page.locator('#code')).toBeHidden();
  await page.getByLabel('Network name').fill('Home');
  await expect(page.locator('#code')).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save PNG' }).click()]);
  expect(file.suggestedFilename()).toBe('qr-code.png');
});

test('home page search opens a tool with the Enter key', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('/');
  await page.keyboard.type('png to jpg');
  await expect(page.locator('#results li').first()).toContainText('Convert or resize');
  await expect(page.locator('#groups')).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/convert-image\/$/);
  await page.goto('/');
  await page.getByRole('searchbox').fill('qqqqzz');
  await expect(page.getByRole('button', { name: /Search by meaning/ })).toBeVisible();
});

test('reads text from an image without contacting another site', async ({ page }) => {
  const hosts = new Set<string>();
  page.context().on('request', (request) => { if (request.url().startsWith('http')) hosts.add(new URL(request.url()).hostname); });
  await page.goto('/image-to-text/');
  await page.getByLabel('Model').selectOption('small'); // Served by this site, so the test needs no download.
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 260 });
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 800, 260);
    context.fillStyle = '#000';
    context.font = '40px Arial, sans-serif';
    context.fillText('Invoice number 48213', 40, 90);
    context.fillText('Payment is due in May', 40, 180);
    return canvas.toDataURL().split(',')[1]!;
  });
  await choose(page, 'scan.png', 'image/png', Buffer.from(base64, 'base64'));
  await expect(page.getByLabel('Text from scan.png')).toHaveValue(/Invoice number 48213\s+Payment is due in May/, { timeout: 20_000 });
  expect([...hosts]).toEqual(['localhost']);
});

test('every page fits a phone, has its own title, and links correctly', async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 360, height: 740 });
  const titles = new Set<string>();
  const links = new Set<string>();
  const paths = ['/', '/privacy/', ...TOOLS.map((tool) => `/${tool.slug}/`)];
  for (const path of paths) {
    await page.goto(path);
    titles.add(await page.title());
    await expect(page.locator('h1')).toHaveCount(1);
    const ids = await page.locator('[id]').evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), `${path} has repeated ids`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
    for (const link of await page.locator('a[href^="/"]').evaluateAll((all) => all.map((a) => a.getAttribute('href')!))) links.add(link);
  }
  expect(titles.size).toBe(paths.length);
  for (const link of links) expect((await request.get(link)).status(), link).toBe(200);
});

test('reads the example receipt and explains the model', async ({ page }) => {
  await page.goto('/image-to-text/');
  await page.getByLabel('Model').selectOption('small'); // Served by this site, so the test needs no download.
  await page.getByRole('button', { name: 'Try an example' }).click();
  await expect(page.getByLabel('Text from receipt.png')).toHaveValue(/Sourdough loaf\s+6\.50[^]*TOTAL\s+14\.55/, { timeout: 30_000 });
  await expect(page.locator('.results img')).toBeVisible();
  await page.getByRole('link', { name: 'See how it did in our tests' }).last().click();
  await expect(page).toHaveURL(/\/models\/#indra-tiny$/);
  await page.locator('#indra-tiny').getByRole('link', { name: 'Try it: Image to text' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Image to text');
});

test('offers the small model where graphics acceleration is missing', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }));
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto('/speech-to-text/');
  await expect(page.getByLabel('Model')).toHaveValue('small');
  await expect(page.getByLabel('Model').locator('option').first()).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
