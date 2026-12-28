# Stayput

Small open-source AI models and everyday tools that run entirely in the browser. Built with Astro, hosted as static files.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local site at http://localhost:8124 |
| `npm run check` | Type check |
| `npm test` | Unit tests with coverage (80% minimum) |
| `npm run build` | Production build in `dist/` |
| `npm run test:e2e` | Browser tests against `dist/` (build first; needs Chrome) |
| `npm run test:ai` | Runs the real AI models in the browser (downloads over 1 GB; needs a graphics chip) |

## Deploy

1. Push to the `main` branch of a GitHub repository.
2. In the repository, open Settings > Pages and set Source to "GitHub Actions".

The workflow works out the address and base path itself, including for a custom domain.

## Add a tool

1. Put the logic in `src/lib/` with tests in `tests/unit/`.
2. Add an entry to `src/data/tools.ts`. The home page, search, page title and help text all come from it.
3. Add a page in `src/pages/` that uses `ToolPage` and one of these:
   - `Workbench`: each file gives one result
   - `FileList`: an ordered list of files gives one result
   - `TextTool`: text in, text out
4. For a "Try an example" button, put the file in `src/assets/examples/`, note its source and license there,
   and copy how `src/scripts/image-labels.ts` loads it.

## AI models

Nothing loads until a tool is used. The runtime (4 to 7 MB, compressed) is served by this site.
Each AI tool offers a best and a small model. Phones and devices without WebGPU start on the small one.

`@huggingface/transformers` is fixed to a preview version, because Cohere Transcribe 2 needs it. Move to 4.4.0 when it is out.

To add or change a model:

1. Fix its exact version in `src/workers/ai.worker.ts` or `src/workers/ocr.worker.ts`.
2. Describe it in `src/data/models.ts`. The model card on the tool page and the `/models/` page come from there.
3. Run it, and write what really happened in `tested`. Update `LAST_TESTED`.
4. Check that its license allows commercial use if the site is going to show ads.

Run `npm run test:ai` every time: the 8-bit
versions of the small image classifiers load without errors but give nonsense answers.

## Before turning on ads

`areAdsEnabled` only reserves the space. You also need the ad code, a consent banner,
an updated privacy page, and a looser content security policy in `src/layouts/Base.astro`.
