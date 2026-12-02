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
    let lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const rawItem of content.items as any[]) {
      if (!('str' in rawItem)) continue;
      const str = rawItem.str as string;
      const y = Array.isArray(rawItem.transform) ? rawItem.transform[5] : null;

      if (lastY !== null && y !== null && Math.abs(lastY - y) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        // Larger vertical gap indicates a new paragraph
        if (Math.abs(lastY - y) > 16) lines.push('');
        currentLine = '';
      }

      currentLine += (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
      if (rawItem.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (text) {
      pages.push(text);
    }
  }

  return {
    pages: pages.length > 0 ? pages : ['No extractable text found in this PDF (it may be a scanned image PDF).'],
    coverDataUrl,
  };
}

export async function loadPdfDocument(buffer: ArrayBuffer) {
  return await pdfjsLib.getDocument({ data: buffer, disableWorker: true } as any).promise;
}

export async function renderPdfPage(pdf: any, pageNum: number, canvas: HTMLCanvasElement): Promise<void> {
  if (!pdf || pageNum < 1 || pageNum > pdf.numPages) return;
  const page = await pdf.getPage(pageNum);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const baseViewport = page.getViewport({ scale: 1 });
  const targetWidth = Math.max(canvas.parentElement?.clientWidth || 360, 320);
  const scale = (targetWidth / baseViewport.width) * dpr;
  const viewport = page.getViewport({ scale });
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
  }
}
