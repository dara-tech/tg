'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudUpload,
  FileUp,
  Languages,
  ListChecks,
  Loader2,
  Moon,
  Search,
  Send,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { getPdfBytes, savePdfBytes, useBooksStore, type UploadedBook } from '@/store/books.store';
import { useUIStore } from '@/store/ui.store';
import { enhanceNoteWithAI, scanBookPageWithAI } from '@/services/aiEnhance.service';
import { speakText } from '@/services/tts.service';
import { loadPdfDocument, parsePdfBook, renderPdfPage } from '@/services/pdfParser';
import { getActiveDriveId, getConnectedDrives, uploadFileToDrive } from '@/features/drive/drive.service';
import { toast } from '@/components/ui/Toast';
import { NoteMarkdown } from '@/components/markdown/NoteMarkdown';
import { TelegramBookImport } from './TelegramBookImport';

function paginateText(raw: string): string[] {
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

function BookReader3D({
  book,
  onPageChange,
  onClose,
}: {
  book: UploadedBook;
  onPageChange: (page: number) => void;
  onClose: () => void;
}) {
  const [pageIndex, setPageIndex] = useState(book.currentPage || 0);
  const [zoom, setZoom] = useState<1 | 1.2 | 1.4>(1.2);
  const [readerTheme, setReaderTheme] = useState<'day' | 'sepia' | 'night'>(() => {
    try {
      const saved = localStorage.getItem('tg_book_theme');
      if (saved === 'day' || saved === 'sepia' || saved === 'night') return saved;
    } catch {
      // ignore
    }
    return 'night';
  });

  const cycleTheme = () => {
    const next = readerTheme === 'night' ? 'sepia' : readerTheme === 'sepia' ? 'day' : 'night';
    setReaderTheme(next);
    try {
      localStorage.setItem('tg_book_theme', next);
    } catch {
      // ignore
    }
  };

  const [aiMode, setAiMode] = useState<'explain' | 'translate' | 'summarize'>('explain');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!book.hasPdfBlob) {
      setPdfDoc(null);
      return;
    }
    getPdfBytes(book.id).then(async (bytes) => {
      if (!bytes || cancelled) return;
      const doc = await loadPdfDocument(bytes);
      if (!cancelled) setPdfDoc(doc);
    });
    return () => {
      cancelled = true;
    };
  }, [book.id, book.hasPdfBlob]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    renderPdfPage(pdfDoc, pageIndex + 1, canvasRef.current);
  }, [pdfDoc, pageIndex]);

  const pages = book.pages.length > 0 ? book.pages : ['Empty book.'];

  const goNext = () => {
    if (pageIndex >= pages.length - 1) return;
    const next = Math.min(pages.length - 1, pageIndex + 1);
    setAiResult(null);
    setPageIndex(next);
    onPageChange(next);
  };

  const goPrev = () => {
    if (pageIndex <= 0) return;
    const prev = Math.max(0, pageIndex - 1);
    setAiResult(null);
    setPageIndex(prev);
    onPageChange(prev);
  };

  const translateCacheRef = useRef<Record<number, string>>({});
  const speakSessionRef = useRef(0);

  const speakKhmerChunks = async (text: string, sessionId: number) => {
    const rawChunks = text
      .split(/(?<=[។.!?\n])\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    let current = '';
    for (const part of rawChunks) {
      if ((current + ' ' + part).trim().length <= 220) {
        current = (current + ' ' + part).trim();
      } else {
        if (current) chunks.push(current);
        if (part.length <= 220) {
          current = part;
        } else {
          for (let i = 0; i < part.length; i += 220) {
            chunks.push(part.slice(i, i + 220));
          }
          current = '';
        }
      }
    }
    if (current) chunks.push(current);

    for (const chunk of chunks) {
      if (speakSessionRef.current !== sessionId) break;
      await speakText(chunk);
    }
  };

  const speakLongKhmer = async (text: string) => {
    const sessionId = ++speakSessionRef.current;
    await speakKhmerChunks(text, sessionId);
  };

  const getPreviousPageContext = async (pageNum: number): Promise<string> => {
    if (pageNum <= 0) return '';
    let prevText = pages[pageNum - 1] || '';
    if (!prevText && book.hasPdfBlob && pdfDoc) {
      try {
        const page = await pdfDoc.getPage(pageNum);
        const content = await page.getTextContent();
        prevText = content.items
          .map((item: any) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      } catch {}
    }
    if (!prevText.trim()) return '';
    const sentences = prevText.trim().split(/(?<=[.!?។])\s+/).filter(Boolean);
    if (sentences.length > 0) {
      return sentences.slice(-3).join(' ').trim();
    }
    return prevText.trim().slice(-300);
  };

  const KHMER_SYSTEM_INSTRUCTION =
    'You are a literary Khmer translator. Translate the provided book page into natural, native-sounding Khmer (ភាសាខ្មែរ). ' +
    'Translate meaning and literary/narrative flow rather than literal word-for-word English syntax. ' +
    'Distinguish natural spoken Khmer in dialogue (using appropriate conversational register and pronouns) from smooth literary Khmer in narration. ' +
    'Keep proper nouns, character names, pronouns, and narrative tone consistent. ' +
    'If read-only previous-page context is provided, use it only for continuity and do NOT translate or repeat it. ' +
    'Preserve paragraph breaks. Output ONLY the Khmer translation of the current page.';

  const buildKhmerUserPrompt = (pageText: string, prevContext: string): string =>
    prevContext
      ? `[Previous page context (read-only, do NOT translate or repeat; use only for pronoun, character name, and tone consistency): ${prevContext}]\n\n[Translate this page:]\n${pageText}`
      : pageText;

  const buildKhmerFallbackPrompt = (pageText: string, prevContext: string): string =>
    `${KHMER_SYSTEM_INSTRUCTION}\n\n${buildKhmerUserPrompt(pageText, prevContext)}`;

  const runLiveTranslate = async (pageText: string, pageNum: number, prevContext = '') => {
    const cached = translateCacheRef.current[pageNum];
    if (cached) {
      setAiResult(cached);
      void speakLongKhmer(cached);
      return;
    }

    const apiKey =
      useUIStore.getState().geminiKeys?.find(Boolean) ||
      (typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_GEMINI_API_KEY : '') ||
      (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_GEMINI_API_KEY : '') ||
      '';

    if (!apiKey) {
      const res = await enhanceNoteWithAI(
        buildKhmerFallbackPrompt(pageText, prevContext),
        'translate'
      );
      translateCacheRef.current[pageNum] = res;
      setAiResult(res);
      void speakLongKhmer(res);
      return;
    }

    setAiResult('');
    const sessionId = ++speakSessionRef.current;
    let ttsQueue: Promise<void> = Promise.resolve();
    let spokenLength = 0;

    const enqueueParagraphs = (text: string, flushAll = false) => {
      if (flushAll) {
        const remaining = text.slice(spokenLength).trim();
        spokenLength = text.length;
        if (remaining) {
          ttsQueue = ttsQueue.then(() => speakKhmerChunks(remaining, sessionId));
        }
        return;
      }
      const lastNewline = text.lastIndexOf('\n');
      const lastKhmerEnd = text.lastIndexOf('។');
      const lastBreak = Math.max(lastNewline, lastKhmerEnd);
      if (lastBreak > spokenLength) {
        const splitEnd = lastBreak === lastKhmerEnd ? lastBreak + 1 : lastBreak;
        const readyText = text.slice(spokenLength, splitEnd).trim();
        if (readyText.length >= 40) {
          spokenLength = lastBreak + 1;
          ttsQueue = ttsQueue.then(() => speakKhmerChunks(readyText, sessionId));
        }
      }
    };

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(
        `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${apiKey}`
      );
      let accumulated = '';
      let settled = false;
      let timer: number | undefined;

      const resetTimer = () => {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          finish(new Error('Gemini Live timeout'));
        }, 12000);
      };
      resetTimer();

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) window.clearTimeout(timer);
        try {
          ws.close();
        } catch {}
        if (err) reject(err);
        else resolve();
      };

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            setup: {
              model: 'models/gemini-3.8-live',
              generationConfig: {
                responseModalities: ['TEXT'],
                temperature: 0.3,
              },
              systemInstruction: {
                parts: [
                  {
                    text: KHMER_SYSTEM_INSTRUCTION,
                  },
                ],
              },
            },
          })
        );
      };

      ws.onmessage = async (event) => {
        resetTimer();
        try {
          const raw = event.data instanceof Blob ? await event.data.text() : String(event.data);
          const msg = JSON.parse(raw);

          if (msg.error) {
            finish(new Error(msg.error.message || 'Gemini Live error'));
            return;
          }

          if (msg.setupComplete) {
            ws.send(
              JSON.stringify({
                clientContent: {
                  turns: [{ role: 'user', parts: [{ text: buildKhmerUserPrompt(pageText, prevContext) }] }],
                  turnComplete: true,
                },
              })
            );
            return;
          }

          const parts = msg.serverContent?.modelTurn?.parts;
          if (Array.isArray(parts)) {
            for (const part of parts) {
              if (typeof part?.text === 'string' && part.text) {
                accumulated += part.text;
                setAiResult(accumulated);
                enqueueParagraphs(accumulated, false);
              }
            }
          }

          if (msg.serverContent?.turnComplete) {
            if (accumulated) {
              translateCacheRef.current[pageNum] = accumulated;
              enqueueParagraphs(accumulated, true);
            }
            finish();
          }
        } catch (e) {
          finish(e instanceof Error ? e : new Error('Failed to parse Gemini Live response'));
        }
      };

      ws.onerror = () => finish(new Error('Gemini Live connection failed'));
      ws.onclose = (ev) => {
        if (!settled) {
          finish(new Error(accumulated ? '' : `Gemini Live closed (${ev.code})`));
        }
      };
    });
  };

  const getCurrentPageText = async (): Promise<string> => {
    if (book.hasPdfBlob && pdfDoc) {
      try {
        const page = await pdfDoc.getPage(pageIndex + 1);
        const content = await page.getTextContent();
        const extracted = content.items
          .map((item: any) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (extracted) return extracted;
      } catch {}
    }
    if (book.hasPdfBlob && canvasRef.current) {
      try {
        const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.85);
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          const ocrText = await scanBookPageWithAI(base64, 'quote', 'image/jpeg');
          if (ocrText.trim()) return ocrText.trim();
        }
      } catch {}
    }
    return pages[pageIndex] || '';
  };

  const runAi = async (mode: 'explain' | 'translate' | 'summarize') => {
    setAiMode(mode);
    setAiLoading(true);
    try {
      const pageText = await getCurrentPageText();
      if (mode === 'translate') {
        const prevContext = await getPreviousPageContext(pageIndex);
        try {
          await runLiveTranslate(pageText, pageIndex, prevContext);
        } catch {
          const res = await enhanceNoteWithAI(
            buildKhmerFallbackPrompt(pageText, prevContext),
            'translate'
          );
          translateCacheRef.current[pageIndex] = res;
          setAiResult(res);
          void speakLongKhmer(res);
        }
        return;
      }
      const noteMode = 'summarize';
      const promptInput =
        mode === 'explain'
          ? `Explain Page ${pageIndex + 1} of "${book.title}" clearly in simple terms:\n\n${pageText}`
          : pageText;
      const res = await enhanceNoteWithAI(promptInput, noteMode);
      setAiResult(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'AI unavailable', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageIndex, pages.length]);

  const currentText = pages[pageIndex] || '';
  const nextText = pages[pageIndex + 1] || '';

  return (
    <div className="fixed inset-0 z-50 bg-tg-bg text-tg-text flex flex-col">
      <header className="px-3 pt-[max(env(safe-area-inset-top),8px)] pb-2.5 border-b border-tg-border/20 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-tg-surface text-tg-text flex items-center justify-center shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex-1 min-w-0 text-center">
          <div className="text-xs font-semibold text-tg-text truncate">{book.title}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {book.hasPdfBlob && (
            <button
              type="button"
              onClick={() => setZoom((z) => (z === 1 ? 1.2 : z === 1.2 ? 1.4 : 1))}
              className="px-2 py-1.5 rounded-xl bg-tg-surface text-tg-text text-[11px] font-semibold"
              title="Toggle PDF Zoom"
            >
              {zoom}x
            </button>
          )}
          <button
            type="button"
            onClick={cycleTheme}
            className="w-8 h-8 rounded-full bg-tg-surface text-tg-text flex items-center justify-center"
            title={`Theme: ${readerTheme}`}
            aria-label={`Theme: ${readerTheme}`}
          >
            {readerTheme === 'night' ? <Moon className="w-3.5 h-3.5 text-tg-blue" /> : <Sun className="w-3.5 h-3.5 text-tg-blue" />}
          </button>
          <button
            type="button"
            onClick={() => runAi('translate')}
            disabled={aiLoading}
            className="w-8 h-8 rounded-full bg-tg-surface text-tg-text flex items-center justify-center disabled:opacity-50"
            title="Live Translate (Gemini 3.8 Live)"
            aria-label="Live Translate"
          >
            <Languages className="w-3.5 h-3.5 text-tg-blue" />
          </button>
          <button
            type="button"
            onClick={() => runAi('explain')}
            disabled={aiLoading}
            className="w-8 h-8 rounded-full bg-tg-blue text-white flex items-center justify-center disabled:opacity-50"
            title="Explain Page"
            aria-label="Explain Page"
          >
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      <div
        className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-4 overflow-hidden perspective-book"
        onTouchStart={(e) => {
          touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStart.current) return;
          const dx = e.changedTouches[0].clientX - touchStart.current.x;
          const dy = e.changedTouches[0].clientY - touchStart.current.y;
          touchStart.current = null;
          if (Math.abs(dx) > Math.abs(dy) * 1.5) {
            if (dx < -55) goNext();
            else if (dx > 55) goPrev();
          }
        }}
      >
        <div className="relative w-full max-w-2xl h-full md:max-h-[820px] flex items-stretch">
          <div
            className={`flex-1 bg-white text-stone-800 ${
              readerTheme === 'night'
                ? 'invert-[0.92] hue-rotate-180'
                : readerTheme === 'sepia'
                  ? 'sepia-[0.28] brightness-[0.96]'
                  : ''
            } ${book.hasPdfBlob ? 'p-0' : 'p-5'} rounded-t-2xl rounded-b-[44px] ${readerTheme === 'night' ? '' : 'shadow-2xl'} flex flex-col justify-between overflow-hidden relative`}
          >
            {!book.hasPdfBlob && (
              <div className={`text-[11px] font-medium flex justify-between ${readerTheme === 'night' ? 'text-stone-400' : 'text-stone-500'}`}>
                <span className="truncate">{book.title}</span>
                <span>p. {pageIndex + 1}</span>
              </div>
            )}
            <div
              className={`flex-1 overflow-y-auto ${zoom > 1.2 ? 'overflow-x-auto' : 'overflow-x-hidden'} overscroll-contain touch-pan-y ${book.hasPdfBlob ? 'p-0' : 'py-2'} text-sm leading-relaxed font-serif flex items-start ${zoom > 1.2 ? 'justify-start' : 'justify-center'}`}
            >
              {book.hasPdfBlob ? (
                pdfDoc ? (
                  <canvas
                    ref={canvasRef}
                    style={
                      zoom === 1.2
                        ? { width: '122%', maxWidth: 'none' }
                        : zoom === 1.4
                          ? { width: '142%', maxWidth: 'none' }
                          : undefined
                    }
                    className={`${zoom === 1 ? 'w-full' : ''} h-auto`}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-stone-400" />
                  </div>
                )
              ) : (
                <NoteMarkdown
                  content={currentText}
                  tone="paper"
                  emptyText="This page has no text."
                  className="w-full"
                />
              )}
            </div>
            <div
              className={`flex items-center justify-between ${book.hasPdfBlob ? 'px-4 py-3' : 'pt-2 px-2'} border-t rounded-b-[44px] bg-stone-100/90 border-stone-200 text-stone-800`}
            >
              <button
                type="button"
                onClick={goPrev}
                disabled={pageIndex <= 0}
                className="h-11 px-4 rounded-full text-xs font-medium flex items-center gap-1 disabled:opacity-40 bg-stone-200 text-stone-800"
              >
                <ChevronLeft className="w-4 h-4" />
                Prev
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = window.prompt(`Jump to page (1 - ${pages.length}):`, String(pageIndex + 1));
                  if (!val) return;
                  const target = Math.max(1, Math.min(pages.length, Number(val) || 1)) - 1;
                  setPageIndex(target);
                  onPageChange(target);
                }}
                className="h-11 text-[11px] font-medium px-3 rounded-full text-stone-600 hover:bg-black/5"
              >
                {pageIndex + 1} / {pages.length}
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={pageIndex >= pages.length - 1}
                className="h-11 px-4 rounded-full text-xs font-medium flex items-center gap-1 disabled:opacity-40 bg-stone-200 text-stone-800"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {(aiLoading || aiResult) && (
        <div className="shrink-0 bg-tg-surface border-t border-tg-border/20 p-4 max-h-56 overflow-y-auto">
          <div className="w-full space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => runAi('explain')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 ${
                    aiMode === 'explain' ? 'bg-tg-blue text-white' : 'bg-tg-bg text-tg-text-hint'
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  Explain
                </button>
                <button
                  type="button"
                  onClick={() => runAi('translate')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 ${
                    aiMode === 'translate' ? 'bg-tg-blue text-white' : 'bg-tg-bg text-tg-text-hint'
                  }`}
                >
                  <Languages className="w-3 h-3" />
                  Translate
                </button>
                <button
                  type="button"
                  onClick={() => runAi('summarize')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 ${
                    aiMode === 'summarize' ? 'bg-tg-blue text-white' : 'bg-tg-bg text-tg-text-hint'
                  }`}
                >
                  <ListChecks className="w-3 h-3" />
                  Summarize
                </button>
              </div>
              <button type="button" onClick={() => setAiResult(null)} className="text-tg-text-hint p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            {aiLoading ? (
              <div className="flex items-center gap-2 text-xs text-tg-text-hint py-1">
                <Loader2 className="w-4 h-4 animate-spin text-tg-blue" />
                <span>AI is reading Page {pageIndex + 1}...</span>
              </div>
            ) : (
              <NoteMarkdown content={aiResult} className="text-[13px] leading-relaxed" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BookHubScreen() {
  const router = useRouter();
  const { books, addBook, updateProgress, deleteBook } = useBooksStore();

  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [readingBookId, setReadingBookId] = useState<string | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const readingBook = books.find((b) => b.id === readingBookId) || null;

  const filteredBooks = books.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return b.title.toLowerCase().includes(q) || b.fileName.toLowerCase().includes(q);
  });

  const ingestFile = async (file: File): Promise<boolean> => {
    setUploading(true);
    setUploadPct(0);

    try {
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
        const text = await file.text();
        pages = paginateText(text);
      }

      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || file.name;

      let uploadedToDrive = false;
      const drives = getConnectedDrives();
      const activeId = getActiveDriveId();
      const activeDrive = drives.find((d) => d.id === activeId) || drives[0];

      if (activeDrive) {
        try {
          await uploadFileToDrive(activeDrive, file, `📚 Book Hub: ${cleanTitle}`, (pct) => {
            setUploadPct(pct);
          });
          uploadedToDrive = true;
        } catch {
          toast('Saved locally (Cloud Drive upload failed)', 'info');
        }
      } else {
        toast('Saved locally (Connect a Drive channel for cloud backup)', 'info');
      }

      const id = addBook({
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

      if (uploadedToDrive) {
        toast(`"${cleanTitle}" uploaded to Cloud Storage`, 'success');
      }
      setReadingBookId(id);
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to read book file', 'error');
      return false;
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await ingestFile(file);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative h-[52px] px-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-tg-surface shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="absolute left-1/2 -translate-x-1/2 text-[15px] font-semibold text-tg-text pointer-events-none">My Book</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.markdown,text/plain,text/markdown,application/pdf"
            onChange={handleUploadFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => setSourceOpen(true)}
            className="px-3 py-1.5 rounded-full bg-tg-blue text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-60 shrink-0"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
            <span>{uploading ? `${uploadPct}%` : 'Upload'}</span>
          </button>
        </div>

        <div className="px-3 pb-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your uploaded books..."
              className="w-full bg-tg-surface border border-tg-border/25 rounded-xl pl-8 pr-3 py-1.5 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none"
            />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-3.5 pb-24">
        {filteredBooks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-tg-blue/15 text-tg-blue flex items-center justify-center">
              <BookOpen className="w-7 h-7" />
            </div>
            <div>
              <p className="text-sm font-semibold text-tg-text">No Books Uploaded Yet</p>
              <p className="text-xs text-tg-text-hint mt-1 max-w-xs">
                Upload a .pdf, .txt, or .md book to read it in 3D, auto-save to Cloud Storage, and use AI Explain on every page.
              </p>
            </div>
            <button
              type="button"
              disabled={uploading}
              onClick={() => setSourceOpen(true)}
              className="px-4 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>Upload Book</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredBooks.map((b) => {
              const pct = b.pages.length > 1 ? Math.round((b.currentPage / (b.pages.length - 1)) * 100) : 0;
              return (
                 <div
                  key={b.id}
                  className="bg-tg-surface rounded-2xl p-3 border border-tg-border/20 flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setReadingBookId(b.id)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left"
                  >
                    {b.coverDataUrl ? (
                      <img src={b.coverDataUrl} alt={b.title} className="w-11 h-14 rounded-xl object-cover shrink-0" />
                    ) : (
                      <div className="w-11 h-14 rounded-xl bg-tg-blue/15 text-tg-blue flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-tg-text truncate">{b.title}</span>
                        {b.uploadedToDrive && (
                          <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-label="Backed up to Cloud" />
                        )}
                      </div>
                      <div className="text-[11px] text-tg-text-hint truncate">
                        {b.pages.length} pages • p. {b.currentPage + 1}
                      </div>
                      <div className="h-1.5 rounded-full bg-tg-bg overflow-hidden">
                        <div className="h-full bg-tg-blue" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteBook(b.id);
                      toast('Book removed', 'info');
                    }}
                    className="p-2 text-red-400 hover:bg-red-500/10 rounded-xl shrink-0"
                    aria-label="Delete book"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {sourceOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setSourceOpen(false)}
        >
          <div
            className="my-auto w-full max-w-md space-y-3 rounded-3xl border border-tg-border/20 bg-tg-surface p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[15px] font-semibold text-tg-text">Add a book</p>
                <p className="text-[11px] text-tg-text-hint">PDF, TXT, or MD</p>
              </div>
              <button
                type="button"
                onClick={() => setSourceOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-tg-bg text-tg-text-hint"
                aria-label="Close add book"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setSourceOpen(false);
                fileInputRef.current?.click();
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-tg-border/20 bg-tg-bg p-3 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tg-blue/10 text-tg-blue">
                <FileUp className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-tg-text">Choose a file</span>
                <span className="block text-[11px] text-tg-text-hint">From this device</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceOpen(false);
                setImportOpen(true);
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-tg-border/20 bg-tg-bg p-3 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tg-blue/10 text-tg-blue">
                <Send className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-tg-text">Import from Telegram</span>
                <span className="block text-[11px] text-tg-text-hint">Saved Messages or any chat</span>
              </span>
            </button>
          </div>
        </div>
      )}

      <TelegramBookImport open={importOpen} onClose={() => setImportOpen(false)} onImport={ingestFile} />

      {readingBook && (
        <BookReader3D
          book={readingBook}
          onPageChange={(p) => updateProgress(readingBook.id, p)}
          onClose={() => setReadingBookId(null)}
        />
      )}
    </div>
  );
}
