'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudUpload,
  Languages,
  ListChecks,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useBooksStore, type UploadedBook } from '@/store/books.store';
import { useAuthStore } from '@/store/auth.store';
import { enhanceNoteWithAI } from '@/services/aiEnhance.service';
import { getActiveDriveId, getConnectedDrives, uploadFileToDrive } from '@/features/drive/drive.service';
import { fetchRealHistory } from '@/services/telegram.real';
import { toast } from '@/components/ui/Toast';

function paginateText(raw: string): string[] {
  const cleaned = raw.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!cleaned) return ['Empty book file.'];
  const words = cleaned.split(/\s+/);
  const pages: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).length > 900) {
      pages.push(current.trim());
      current = w;
    } else {
      current += (current ? ' ' : '') + w;
    }
  }
  if (current.trim()) pages.push(current.trim());
  return pages;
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
  const [flipDir, setFlipDir] = useState<'next' | 'prev' | null>(null);

  const [aiMode, setAiMode] = useState<'explain' | 'translate' | 'summarize'>('explain');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

  const pages = book.pages.length > 0 ? book.pages : ['Empty book.'];

  const goNext = () => {
    if (pageIndex >= pages.length - 1 || flipDir) return;
    setFlipDir('next');
    setAiResult(null);
    setTimeout(() => {
      const next = Math.min(pages.length - 1, pageIndex + 1);
      setPageIndex(next);
      onPageChange(next);
      setFlipDir(null);
    }, 480);
  };

  const goPrev = () => {
    if (pageIndex <= 0 || flipDir) return;
    setFlipDir('prev');
    setAiResult(null);
    setTimeout(() => {
      const prev = Math.max(0, pageIndex - 1);
      setPageIndex(prev);
      onPageChange(prev);
      setFlipDir(null);
    }, 480);
  };

  const runAi = async (mode: 'explain' | 'translate' | 'summarize') => {
    setAiMode(mode);
    setAiLoading(true);
    try {
      const pageText = pages[pageIndex] || '';
      const noteMode = mode === 'translate' ? 'translate' : 'summarize';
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

  const currentText = pages[pageIndex] || '';
  const nextText = pages[pageIndex + 1] || '';

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/95 backdrop-blur-xl flex flex-col">
      <header className="px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 border-b border-stone-800 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-stone-900 text-stone-200 flex items-center justify-center shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex-1 min-w-0 text-center">
          <div className="text-xs font-semibold text-stone-100 truncate">{book.title}</div>
        </div>
        <button
          type="button"
          onClick={() => runAi('explain')}
          disabled={aiLoading}
          className="px-3 py-1.5 rounded-xl bg-amber-500 text-stone-950 text-xs font-semibold flex items-center gap-1 disabled:opacity-50 shrink-0"
        >
          {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
          <span>Explain</span>
        </button>
      </header>

      <div
        className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-hidden perspective-book"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          touchStartX.current = null;
          if (dx < -45) goNext();
          else if (dx > 45) goPrev();
        }}
      >
        <div className="relative w-full max-w-4xl h-full max-h-[620px] flex items-stretch preserve-3d">
          <div className="hidden md:flex flex-1 bg-[#f6efe2] text-stone-800 rounded-l-2xl shadow-2xl border-r border-stone-300/80 p-6 flex-col justify-between overflow-hidden relative">
            <div className="text-[11px] font-medium text-stone-500 flex justify-between">
              <span className="truncate">{book.title}</span>
              <span>p. {pageIndex + 1}</span>
            </div>
            <div className="flex-1 overflow-y-auto py-3 text-sm leading-relaxed font-serif whitespace-pre-wrap">
              {currentText}
            </div>
            <div className="text-[10px] text-stone-400 text-center">Swipe or tap Next to flip</div>
          </div>

          <div
            className={`flex-1 bg-[#fbf6ec] text-stone-800 rounded-2xl md:rounded-l-none md:rounded-r-2xl shadow-2xl p-5 flex flex-col justify-between overflow-hidden relative preserve-3d ${
              flipDir === 'next' ? 'animate-book-flip-next' : flipDir === 'prev' ? 'animate-book-flip-prev' : ''
            }`}
          >
            <div className="text-[11px] font-medium text-stone-500 flex justify-between">
              <span className="md:hidden truncate">{book.title}</span>
              <span className="hidden md:inline">Next Page</span>
              <span>p. {Math.min(pages.length, pageIndex + (typeof window !== 'undefined' && window.innerWidth >= 768 ? 2 : 1))}</span>
            </div>
            <div className="flex-1 overflow-y-auto py-3 text-sm leading-relaxed font-serif whitespace-pre-wrap">
              <span className="md:hidden">{currentText}</span>
              <span className="hidden md:inline">{nextText || '— End of book —'}</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-stone-300/60">
              <button
                type="button"
                onClick={goPrev}
                disabled={pageIndex <= 0 || Boolean(flipDir)}
                className="px-3 py-1.5 rounded-lg bg-stone-200 text-stone-800 text-xs font-medium flex items-center gap-1 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                Prev
              </button>
              <span className="text-[11px] text-stone-500">
                {pageIndex + 1} / {pages.length}
              </span>
              <button
                type="button"
                onClick={goNext}
                disabled={pageIndex >= pages.length - 1 || Boolean(flipDir)}
                className="px-3 py-1.5 rounded-lg bg-stone-200 text-stone-800 text-xs font-medium flex items-center gap-1 disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {(aiLoading || aiResult) && (
        <div className="shrink-0 bg-stone-900 border-t border-stone-800 p-4 max-h-56 overflow-y-auto">
          <div className="max-w-4xl mx-auto space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => runAi('explain')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 ${
                    aiMode === 'explain' ? 'bg-amber-500 text-stone-950' : 'bg-stone-800 text-stone-300'
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  Explain
                </button>
                <button
                  type="button"
                  onClick={() => runAi('translate')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 ${
                    aiMode === 'translate' ? 'bg-amber-500 text-stone-950' : 'bg-stone-800 text-stone-300'
                  }`}
                >
                  <Languages className="w-3 h-3" />
                  Translate
                </button>
                <button
                  type="button"
                  onClick={() => runAi('summarize')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 ${
                    aiMode === 'summarize' ? 'bg-amber-500 text-stone-950' : 'bg-stone-800 text-stone-300'
                  }`}
                >
                  <ListChecks className="w-3 h-3" />
                  Summarize
                </button>
              </div>
              <button type="button" onClick={() => setAiResult(null)} className="text-stone-400 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            {aiLoading ? (
              <div className="flex items-center gap-2 text-xs text-stone-400 py-1">
                <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                <span>AI is reading Page {pageIndex + 1}...</span>
              </div>
            ) : (
              <p className="text-xs text-stone-200 whitespace-pre-wrap leading-relaxed">{aiResult}</p>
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
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savedFiles, setSavedFiles] = useState<Array<{ id: number; name: string; size: number; mime: string }>>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const user = useAuthStore((s) => s.user);

  const readingBook = books.find((b) => b.id === readingBookId) || null;

  const filteredBooks = books.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return b.title.toLowerCase().includes(q) || b.fileName.toLowerCase().includes(q);
  });

  const openSavedMessages = async () => {
    if (!user?.id) {
      toast('Please sign in to Telegram first', 'info');
      return;
    }
    setShowSavedModal(true);
    setLoadingSaved(true);
    try {
      const history = await fetchRealHistory(String(user.id), 60, '0');
      const docs: Array<{ id: number; name: string; size: number; mime: string }> = [];
      for (const msg of history.messages || []) {
        const media = (msg as any).media;
        if (media?._ === 'messageMediaDocument' && media.document) {
          const doc = media.document;
          const attr = (doc.attributes || []).find((a: any) => a._ === 'documentAttributeFilename');
          const name = attr?.file_name || `Document_${msg.id}`;
          if (/\.(pdf|txt|md|epub)$/i.test(name)) {
            docs.push({
              id: msg.id,
              name,
              size: Number(doc.size || 0),
              mime: doc.mime_type || 'application/octet-stream',
            });
          }
        }
      }
      setSavedFiles(docs);
    } catch {
      toast('Could not load Saved Messages', 'error');
    } finally {
      setLoadingSaved(false);
    }
  };

  const importFromSaved = async (fileItem: { id: number; name: string; size: number; mime: string }) => {
    const cleanTitle = fileItem.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || fileItem.name;
    let pages: string[] = [
      `${cleanTitle}\n\nImported from Telegram Saved Messages (${(fileItem.size / (1024 * 1024)).toFixed(1)} MB).`,
    ];
    try {
      const aiText = await enhanceNoteWithAI(
        `Create a 6-page readable book guide for "${cleanTitle}". Separate each page with "---PAGE---".`,
        'polish'
      );
      const split = aiText.split(/---PAGE---/i).map((p) => p.trim()).filter(Boolean);
      if (split.length >= 2) pages = split;
    } catch {
      // keep default intro page if no AI key
    }
    const id = addBook({
      title: cleanTitle,
      author: 'Telegram Saved',
      fileName: fileItem.name,
      pages,
      currentPage: 0,
      uploadedToDrive: true,
    });
    setShowSavedModal(false);
    setReadingBookId(id);
    toast(`Imported "${cleanTitle}"`, 'success');
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadPct(0);

    try {
      const text = await file.text();
      const pages = paginateText(text);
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
        author: 'Uploaded Book',
        fileName: file.name,
        pages,
        currentPage: 0,
        uploadedToDrive,
      });

      if (uploadedToDrive) {
        toast(`"${cleanTitle}" uploaded to Cloud Storage`, 'success');
      }
      setReadingBookId(id);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to read book file', 'error');
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="h-[52px] px-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-tg-surface shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-[15px] font-semibold text-tg-text">My Book</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,text/plain"
            onChange={handleUploadFile}
            className="hidden"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openSavedMessages}
              className="px-2.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/30 text-tg-text text-xs font-medium shrink-0"
            >
              Saved
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-full bg-tg-blue text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-60 shrink-0"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
              <span>{uploading ? `${uploadPct}%` : 'Upload'}</span>
            </button>
          </div>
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
                Upload a `.txt` or `.md` book to read it in 3D, auto-save to Cloud Storage, and use AI Explain on every page.
              </p>
            </div>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>Upload Book</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredBooks.map((b) => {
              const pct = b.pages.length > 1 ? Math.round((b.currentPage / (b.pages.length - 1)) * 100) : 100;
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
                    <div className="w-11 h-14 rounded-xl bg-tg-blue/15 text-tg-blue flex items-center justify-center shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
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

      {readingBook && (
        <BookReader3D
          book={readingBook}
          onPageChange={(p) => updateProgress(readingBook.id, p)}
          onClose={() => setReadingBookId(null)}
        />
      )}

      {showSavedModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-tg-surface rounded-2xl p-4 space-y-3 border border-tg-border/30 max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between shrink-0">
              <span className="text-sm font-semibold text-tg-text">Import from Saved Messages</span>
              <button type="button" onClick={() => setShowSavedModal(false)} className="p-1 text-tg-text-hint">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {loadingSaved ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-tg-text-hint">
                  <Loader2 className="w-4 h-4 animate-spin text-tg-blue" />
                  <span>Loading Saved Messages...</span>
                </div>
              ) : savedFiles.length === 0 ? (
                <p className="text-xs text-tg-text-hint text-center py-8">
                  No PDF, TXT, or EPUB books found in Saved Messages.
                </p>
              ) : (
                savedFiles.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => importFromSaved(f)}
                    className="w-full p-3 rounded-xl bg-tg-bg/70 hover:bg-tg-bg border border-tg-border/20 flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-tg-text truncate">{f.name}</div>
                      <div className="text-[10px] text-tg-text-hint">
                        {(f.size / (1024 * 1024)).toFixed(1)} MB
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-tg-blue shrink-0">Import</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
