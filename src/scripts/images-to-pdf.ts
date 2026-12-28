import { PageSizes, PDFDocument, type PDFImage } from 'pdf-lib';
import { formatBytes } from '../lib/format';
import { detectMime, stripMetadata } from '../lib/metadata';
import { draw, encode, largestScale, openPicture } from './canvas';
import { find, saveBlob, toolRoot } from './dom';
import { setupFileList } from './file-list';
import { toPdfBlob } from './pdf';

const MARGIN = 28;
const POINTS_PER_PIXEL = 0.75;
const root = toolRoot();
const pageSize = find<HTMLSelectElement>(root, '#size');

/** Upright JPEG and PNG data goes in unchanged. Anything else is drawn again as JPEG. */
async function embed(pdf: PDFDocument, file: File): Promise<PDFImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectMime(bytes);
  if (mime === 'image/png') return pdf.embedPng(bytes);
  if (mime === 'image/jpeg' && (stripMetadata(bytes).summary.orientation ?? 1) === 1) return pdf.embedJpg(bytes);
  const picture = await openPicture(file);
  try {
    const jpeg = await encode(draw(picture, largestScale(picture), '#fff'), 'image/jpeg');
    return await pdf.embedJpg(await jpeg.arrayBuffer());
  } finally {
    picture.close();
  }
}

function addPage(pdf: PDFDocument, image: PDFImage): void {
  if (pageSize.value === 'fit') {
    const [width, height] = [image.width * POINTS_PER_PIXEL, image.height * POINTS_PER_PIXEL];
    pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
    return;
  }
  const [short, long] = pageSize.value === 'letter' ? PageSizes.Letter : PageSizes.A4;
  const [pageWidth, pageHeight] = image.width > image.height ? [long, short] : [short, long];
  const { width, height } = image.scaleToFit(pageWidth - MARGIN * 2, pageHeight - MARGIN * 2);
  pdf.addPage([pageWidth, pageHeight]).drawImage(image, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
}

setupFileList(root, async (files) => {
  const pdf = await PDFDocument.create();
  for (const file of files) addPage(pdf, await embed(pdf, file));
  const blob = await toPdfBlob(pdf);
  saveBlob(blob, 'images.pdf');
  return `Saved images.pdf: ${files.length} page${files.length === 1 ? '' : 's'}, ${formatBytes(blob.size)}.`;
});
