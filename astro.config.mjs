import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

// The deploy workflow sets both, so the same code works on github.io/<repo>/ and on a custom domain.
// GitHub reports http for custom domains behind Cloudflare, but the public address is https.
const site = process.env.SITE_URL?.replace(/^http:/, 'https:') || 'http://localhost:8124';
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site,
  base,
  // Windows often reserves Astro's usual port, 4321.
  server: { port: 8124 },
  trailingSlash: 'always',
  integrations: [sitemap()],
  // Everything is an external file so the page can forbid inline code and all network requests (see Base.astro).
  build: { inlineStylesheets: 'never' },
  vite: {
    build: { assetsInlineLimit: 0 },
    worker: { format: 'es' },
    // The plain runtime is 14 MB. The WebGPU one is 27 MB, over the 25 MiB file limit on Cloudflare Pages.
    resolve: { alias: { 'onnxruntime-web/webgpu': 'onnxruntime-web/wasm' } },
    optimizeDeps: { exclude: ['@huggingface/transformers', 'onnxruntime-web'] },
  },
});
