import { EncryptedPDFError, PDFDocument } from 'pdf-lib';
import { UserFacingError } from './dom';

export async function openPdf(file: File): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(await file.arrayBuffer());
  } catch (cause) {
    const isLocked = cause instanceof EncryptedPDFError;
    throw new UserFacingError(isLocked ? `${file.name} has a password. Remove it first.` : `${file.name} could not be opened as a PDF.`, { cause });
  }
}

export async function toPdfBlob(pdf: PDFDocument): Promise<Blob> {
  return new Blob([(await pdf.save()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}
