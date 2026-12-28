// The PDF viewer loads these only for files that do not carry their own fonts. They are copied, not committed.
import { cpSync } from 'node:fs';

for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  cpSync(`node_modules/pdfjs-dist/${folder}`, `public/pdfjs/${folder}`, { recursive: true });
}
