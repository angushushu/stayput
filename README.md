# Stayput

Everyday file, text and AI tools that run entirely in the browser. Built with Astro, hosted as static files.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local site at http://localhost:8124 |
| `npm run check` | Type check |
| `npm test` | Unit tests with coverage (80% minimum) |
| `npm run build` | Production build in `dist/` |
| `npm run test:e2e` | Browser tests against `dist/` (build first; needs Chrome) |
| `npm run test:ai` | Runs the real AI models in the browser (downloads about 200 MB) |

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

## AI models

Nothing loads until a tool is used. The runtime (14 MB) is served by this site and shared by every AI tool.

| Tool | Model | Size | From |
|---|---|---|---|
| Image to text | `datalab-to/indra-tiny` | 0.5 MB | this site (`src/assets/ocr/`) |
| Speech to text | `onnx-community/whisper-tiny`, `Xenova/whisper-base` | 41 MB, 77 MB | Hugging Face |
| Remove background | `Xenova/modnet` | 7 MB | Hugging Face |
| Label an image | `onnx-community/mobilenetv4_conv_small.e2400_r224_in1k` (fp16) | 8 MB | Hugging Face |
| Search by meaning | `Xenova/all-MiniLM-L6-v2` | 23 MB | Hugging Face |

Versions are fixed in `src/workers/ai.worker.ts`. Run `npm run test:ai` after changing one: the 8-bit
versions of the small image classifiers load without errors but give nonsense answers.

## Before turning on ads

`areAdsEnabled` only reserves the space. You also need the ad code, a consent banner,
an updated privacy page, and a looser content security policy in `src/layouts/Base.astro`.
