import { PDFDocument } from 'pdf-lib';
import { parsePageRanges } from '../lib/pages';
import { describeError, find, saveBlob, toolRoot } from './dom';
import { setupFileList } from './file-list';
import { openPdf, toPdfBlob } from './pdf';

const root = toolRoot();
const pages = find<HTMLInputElement>(root, '#pages');
const status = find<HTMLElement>(root, '.status');

setupFileList(root, async ([file]) => {
  const source = await openPdf(file!);
  const numbers = parsePageRanges(pages.value, source.getPageCount());
  const output = await PDFDocument.create();
  for (const page of await output.copyPages(source, numbers.map((number) => number - 1))) output.addPage(page);
  const name = `${file!.name.replace(/\.pdf$/i, '')}-pages.pdf`;
  saveBlob(await toPdfBlob(output), name);
  return `Saved ${name}: ${numbers.length} page${numbers.length === 1 ? '' : 's'}.`;
}, {
  isMultiple: false,
  onChange: ([file]) => {
    if (!file) return;
    openPdf(file)
      .then((pdf) => { status.textContent = `This file has ${pdf.getPageCount()} pages.`; })
      .catch((error: unknown) => { status.textContent = describeError(error); });
  },
});
