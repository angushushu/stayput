import { PDFDocument } from 'pdf-lib';
import { formatBytes } from '../lib/format';
import { saveBlob, toolRoot } from './dom';
import { setupFileList } from './file-list';
import { openPdf, toPdfBlob } from './pdf';

setupFileList(toolRoot(), async (files) => {
  const merged = await PDFDocument.create();
  for (const file of files) {
    const source = await openPdf(file);
    for (const page of await merged.copyPages(source, source.getPageIndices())) merged.addPage(page);
  }
  const blob = await toPdfBlob(merged);
  saveBlob(blob, 'merged.pdf');
  return `Saved merged.pdf: ${merged.getPageCount()} pages, ${formatBytes(blob.size)}.`;
});
