import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

/** A 4-second film with a tone. The left half turns from red to blue after 2 seconds. */
async function recordFilm(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    const context = canvas.getContext('2d')!;
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const sink = audio.createMediaStreamDestination();
    tone.connect(sink);
    tone.start();
    const stream = canvas.captureStream(30);
    stream.addTrack(sink.stream.getAudioTracks()[0]!);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 8_000_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => parts.push(data);
    const begin = performance.now();
    const timer = setInterval(() => {
      context.fillStyle = performance.now() - begin < 2000 ? '#f00' : '#00f';
      context.fillRect(0, 0, 640, 720);
      for (let i = 0; i < 400; i += 1) {
        context.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`;
        context.fillRect(640 + Math.random() * 640, Math.random() * 720, 40, 40);
      }
    }, 33);
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, 4000));
    recorder.stop();
    await new Promise((resolve) => { recorder.onstop = resolve; });
    clearInterval(timer);
    let text = '';
    new Uint8Array(await new Blob(parts).arrayBuffer()).forEach((byte) => { text += String.fromCharCode(byte); });
    return btoa(text);
  });
  return Buffer.from(bytes, 'base64');
}

test('trims, fits a size and saves a frame', async ({ page }) => {
  test.setTimeout(120_000); // Without a graphics chip, the build server needs several slow tries.
  page.on('console', (message) => { if (message.type() === 'error') throw new Error(message.text()); });
  await page.goto('/edit-video/');
  const film = await recordFilm(page);
  await page.locator('#files').setInputFiles({ name: 'film.webm', mimeType: 'video/webm', buffer: film });
  await expect(page.locator('.status')).toContainText('1280 × 720, 0:');

  await page.getByLabel('Start', { exact: true }).fill('0:02.5');
  await page.getByLabel('End', { exact: true }).fill('0:03.5');
  await page.getByLabel('Largest file').fill('0.3');
  const saved = page.waitForEvent('download', { timeout: 100_000 });
  saved.catch(() => {}); // The status below says more about a failure.
  await page.getByRole('button', { name: 'Save video' }).click();
  await expect(page.locator('.status')).toContainText('Saved', { timeout: 90_000 });
  const small = await saved;
  const bytes = await readFile(await small.path());
  expect(small.suggestedFilename()).toBe('film-edited.mp4');
  expect(bytes.length).toBeLessThanOrEqual(300_000);
  expect(bytes.subarray(4, 8).toString()).toBe('ftyp');

  // The result opens again, is one second long, and starts in the blue part.
  await page.locator('#files').setInputFiles({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: bytes });
  await expect(page.locator('.status')).toContainText(/, 0:01(\.\d)?, /);
  const [frame] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save this frame' }).click()]);
  expect(frame.suggestedFilename()).toBe('clip-0-00.png');
  const { data, info } = await sharp(await frame.path()).raw().toBuffer({ resolveWithObject: true });
  const middle = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 4)) * info.channels;
  expect(data[middle + 2]).toBeGreaterThan(200);
  expect(data[middle]).toBeLessThan(50);
});
