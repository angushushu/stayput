import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const PORT = 8123;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  // Uses the installed Chrome, so there is no browser download.
  use: { channel: 'chrome', baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: 'tools', testMatch: ['tools.spec.ts', 'everyday.spec.ts', 'pdf-sign.spec.ts', 'video.spec.ts', 'handwriting.spec.ts', 'lighthouse.spec.ts'] },
    // Downloads about 200 MB of models from Hugging Face, so it is run by hand.
    { name: 'ai', testMatch: 'ai.spec.ts', timeout: 180_000,
      // A pretend microphone that plays the test recording.
      use: { permissions: ['microphone'], launchOptions: { args: [
        '--enable-gpu', '--use-angle=d3d11', // The best models need the real graphics chip.
        '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${resolve('tests/fixtures/speech.wav')}`,
      ] } } },
  ],
  // Tests the real build, because the content security policy only exists there.
  webServer: { command: `npm run preview -- --port ${PORT}`, port: PORT, reuseExistingServer: false },
});
