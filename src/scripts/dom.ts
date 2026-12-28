import { ImageFormatError } from '../lib/bytes';
import { TargetUnreachableError } from '../lib/compress';

/** An expected problem whose message is written for the person using the tool. */
export class UserFacingError extends Error {
  override name = 'UserFacingError';
}

export function find<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

export const toolRoot = (): HTMLElement => find(document, '[data-tool]');

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, properties: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Node[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

/** SyntaxError and RangeError come from checks on what the person typed, so their messages are safe to show. */
export function describeError(error: unknown): string {
  const isExpected = [ImageFormatError, TargetUnreachableError, UserFacingError, SyntaxError, RangeError]
    .some((type) => error instanceof type);
  if (isExpected) return (error as Error).message;
  console.error(error);
  return 'Something went wrong with this file. It may be damaged or too large for this browser.';
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  element('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function copyText(button: HTMLButtonElement, text: string): Promise<void> {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Press Ctrl+C to copy';
  }
  setTimeout(() => { button.textContent = label; }, 1500);
}

/** Handled on the whole page, so a near miss does not make the browser open the file. */
export function acceptFiles(root: HTMLElement, onFiles: (files: File[]) => void): void {
  const zone = find<HTMLElement>(root, '.drop');
  const input = find<HTMLInputElement>(root, '#files');
  input.addEventListener('change', () => {
    onFiles([...(input.files ?? [])]);
    input.value = '';
  });
  document.addEventListener('dragover', (event) => {
    event.preventDefault();
    zone.classList.add('over');
  });
  document.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) zone.classList.remove('over');
  });
  document.addEventListener('drop', (event) => {
    event.preventDefault();
    zone.classList.remove('over');
    onFiles([...(event.dataTransfer?.files ?? [])]);
  });
}
