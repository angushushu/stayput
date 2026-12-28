/** Shows PDF pages as pictures, each drawn only when it comes into view. */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { element } from './dom';

const MAX_SHARPNESS = 2;
const assets = new URL(`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}pdfjs/`, location.origin).href;

export interface Sheet {
  node: HTMLElement;
  /** Width in points, as people see the page. */
  width: number;
}

export interface PdfView {
  sheets: Sheet[];
  close(): void;
}

async function drawPage(page: PDFPageProxy, canvas: HTMLCanvasElement): Promise<void> {
  const width = page.getViewport({ scale: 1 }).width;
  const viewport = page.getViewport({ scale: (canvas.clientWidth / width) * Math.min(MAX_SHARPNESS, devicePixelRatio) });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
}

export async function viewPdf(file: File, parent: HTMLElement): Promise<PdfView> {
  pdfjs.GlobalWorkerOptions.workerPort ??= new Worker(new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' });
  const pdf: PDFDocumentProxy = await pdfjs.getDocument({
    data: await file.arrayBuffer(), useWorkerFetch: true, // The page itself may not make requests.
    cMapUrl: `${assets}cmaps/`, standardFontDataUrl: `${assets}standard_fonts/`, wasmUrl: `${assets}wasm/`, iccUrl: `${assets}iccs/`,
  }).promise;
  const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
  const waiting = new Map<Element, PDFPageProxy>();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const page = waiting.get(target);
      if (!page || !isIntersecting) continue;
      waiting.delete(target);
      void drawPage(page, target as HTMLCanvasElement).catch((error: unknown) => console.warn(error));
    }
  }, { rootMargin: '600px' });
  const sheets = pages.map((page, i): Sheet => {
    const { width, height } = page.getViewport({ scale: 1 });
    const canvas = element('canvas');
    canvas.style.aspectRatio = `${width} / ${height}`;
    const node = element('div', { className: 'sheet', tabIndex: 0, role: 'group', ariaLabel: `Page ${i + 1}` }, canvas);
    waiting.set(canvas, page);
    return { node, width: width / page.userUnit };
  });
  parent.replaceChildren(...sheets.map((sheet) => sheet.node));
  waiting.forEach((_, canvas) => observer.observe(canvas));
  return {
    sheets,
    close: () => {
      observer.disconnect();
      void pdf.loadingTask.destroy();
    },
  };
}
