import { savePdfBytes, useBooksStore } from '@/store/books.store';
import { parsePdfBook } from '@/services/pdfParser';
import { getActiveDriveId, getConnectedDrives, uploadFileToDrive } from '@/features/drive/drive.service';

const BOOK_EXTENSIONS = ['pdf', 'txt', 'md', 'markdown'];

export function isSupportedBookFile(fileName?: string, mimeType?: string): boolean {
  const ext = (fileName || '').split('/').pop()?.split('.').pop()?.toLowerCase() || '';
  if (BOOK_EXTENSIONS.includes(ext)) return true;
  return mimeType === 'application/pdf' || mimeType === 'text/plain' || mimeType === 'text/markdown';
}

export function paginateText(raw: string): string[] {
  const cleaned = raw.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!cleaned) return ['Empty book file.'];
  const MAX_PAGE = 900;
  const pages: string[] = [];
  let current = '';
  const flush = () => {
    if (current.trim()) pages.push(current.trim());
    current = '';
  };
  for (const line of cleaned.split('\n')) {
    if (line.length > MAX_PAGE) {
      flush();
      for (const w of line.split(/\s+/)) {
        if ((current + ' ' + w).length > MAX_PAGE) {
          if (current.trim()) pages.push(current.trim());
          current = w;
        } else {
          current += (current ? ' ' : '') + w;
        }
      }
      continue;
    }
    if ((current + '\n' + line).length > MAX_PAGE) {
      flush();
      current = line;
    } else {
      current += (current ? '\n' : '') + line;
    }
  }
  flush();
  return pages.length ? pages : ['Empty book file.'];
}

export interface IngestBookResult {
  id: string;
  title: string;
  isPdf: boolean;
  uploadedToDrive: boolean;
  driveName?: string;
  driveFailed: boolean;
}

export async function ingestBookFile(
  file: File,
  options: { onProgress?: (pct: number) => void } = {}
): Promise<IngestBookResult> {
  const header = await file.slice(0, 5).text();
  const isPdf =
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf') ||
    header === '%PDF-';

  let pages: string[] = [];
  let coverDataUrl: string | undefined;
  let pdfBuffer: ArrayBuffer | undefined;

  if (isPdf) {
    pdfBuffer = await file.arrayBuffer();
    const parsed = await parsePdfBook(file);
    pages = parsed.pages;
    coverDataUrl = parsed.coverDataUrl;
  } else {
    pages = paginateText(await file.text());
  }

  const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || file.name;

  let uploadedToDrive = false;
  let driveName: string | undefined;
  let driveFailed = false;
  const drives = getConnectedDrives();
  const activeId = getActiveDriveId();
  const activeDrive = drives.find((d) => d.id === activeId) || drives[0];

  if (activeDrive) {
    try {
      await uploadFileToDrive(activeDrive, file, `📚 Book Hub: ${cleanTitle}`, (pct) => {
        options.onProgress?.(pct);
      });
      uploadedToDrive = true;
      driveName = activeDrive.name;
    } catch {
      driveFailed = true;
    }
  }

  const id = useBooksStore.getState().addBook({
    title: cleanTitle,
    author: isPdf ? 'PDF Book' : 'Uploaded Book',
    fileName: file.name,
    pages,
    currentPage: 0,
    coverDataUrl,
    hasPdfBlob: Boolean(pdfBuffer),
    uploadedToDrive,
  });

  if (pdfBuffer) {
    await savePdfBytes(id, pdfBuffer);
  }

  return { id, title: cleanTitle, isPdf, uploadedToDrive, driveName, driveFailed };
}
