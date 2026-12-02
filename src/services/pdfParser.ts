import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

// Polyfill ReadableStream[Symbol.asyncIterator] for iOS Safari / WKWebView
if (
  typeof ReadableStream !== 'undefined' &&
  !(ReadableStream.prototype as any)[Symbol.asyncIterator]
) {
  (ReadableStream.prototype as any)[Symbol.asyncIterator] = async function* () {
    const reader = this.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return;
        yield value;
      }
    } finally {
      reader.releaseLock();
    }
  };
}

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface ParsedPdfBook {
  pages: string[];
  coverDataUrl?: string;
}

/**
 * Extracts readable text pages and renders page 1 as a cover thumbnail from a PDF file.
 */
export async function parsePdfBook(file: File | Blob): Promise<ParsedPdfBook> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer, disableWorker: true } as any).promise;

  let coverDataUrl: string | undefined;
  try {
    const firstPage = await pdf.getPage(1);
    const viewport = firstPage.getViewport({ scale: 0.6 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await firstPage.render({ canvasContext: ctx, viewport, canvas } as any).promise;
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.75);
    }
  } catch {
    // Cover rendering is optional
  }

  const pages: string[] = [];
  const maxPages = Math.min(pdf.numPages, 300);
  for (let i = 1; i <= maxPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item: any) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      pages.push(text);
    }
  }

  return {
    pages: pages.length > 0 ? pages : ['No extractable text found in this PDF (it may be a scanned image PDF).'],
    coverDataUrl,
  };
}
