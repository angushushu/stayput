/** Writes signatures, text and highlights onto PDF pages. */
import { BlendMode, degrees, rgb, StandardFonts, type PDFDocument, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Drawing } from './ink';

/** A box on the page as people see it: parts of its width and height, from the top left corner. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Content =
  | { kind: 'ink'; drawing: Drawing; color: string }
  | { kind: 'text'; text: string; size: number; color: string }
  | { kind: 'image'; png: Uint8Array }
  | { kind: 'highlight' };
export type Mark = Content & { page: number; box: Box };

/** Makes a picture of text that the built-in PDF font cannot write, such as Chinese. */
export type TextPainter = (text: string, size: number, color: string) => Promise<{ png: Uint8Array; width: number; height: number }>;

/** Space from the top of a line to the foot of the letters, as a part of the text size. */
export const TEXT_BASELINE = 0.95;
const HIGHLIGHT = rgb(1, 0.9, 0.2);

function parseColor(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

/** The page may be stored turned on its side, or with its corner somewhere other than zero. */
export function pageFrame(page: PDFPage) {
  const { x, y, width, height } = page.getCropBox();
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const isSideways = turn === 90 || turn === 270;
  const toPdf = (across: number, down: number): { x: number; y: number } => {
    if (turn === 90) return { x: x + down, y: y + across };
    if (turn === 180) return { x: x + width - across, y: y + down };
    if (turn === 270) return { x: x + width - down, y: y + height - across };
    return { x: x + across, y: y + height - down };
  };
  return { turn, width: isSideways ? height : width, height: isSideways ? width : height, toPdf };
}

function canWrite(font: PDFFont, text: string): boolean {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function addMarks(pdf: PDFDocument, marks: readonly Mark[], paintText: TextPainter): Promise<void> {
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const mark of marks) {
    const page = pdf.getPage(mark.page);
    const frame = pageFrame(page);
    const rotate = degrees(frame.turn);
    const [left, top] = [mark.box.x * frame.width, mark.box.y * frame.height];
    const [width, height] = [mark.box.width * frame.width, mark.box.height * frame.height];
    const foot = frame.toPdf(left, top + height);
    switch (mark.kind) {
      case 'highlight':
        page.drawRectangle({ ...foot, width, height, rotate, color: HIGHLIGHT, blendMode: BlendMode.Multiply });
        break;
      case 'image':
        page.drawImage(await pdf.embedPng(mark.png), { ...foot, width, height, rotate });
        break;
      case 'ink':
        page.drawSvgPath(mark.drawing.path, { ...frame.toPdf(left, top), scale: width / mark.drawing.width, rotate, color: parseColor(mark.color) });
        break;
      case 'text':
        if (canWrite(font, mark.text)) {
          page.drawText(mark.text, { ...frame.toPdf(left, top + mark.size * TEXT_BASELINE), size: mark.size, font, rotate, color: parseColor(mark.color) });
        } else {
          const picture = await paintText(mark.text, mark.size, mark.color);
          page.drawImage(await pdf.embedPng(picture.png), { ...frame.toPdf(left, top + picture.height), width: picture.width, height: picture.height, rotate });
        }
        break;
    }
  }
}
