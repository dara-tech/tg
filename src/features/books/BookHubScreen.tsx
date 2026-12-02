'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Languages,
  ListChecks,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useBooksStore, type BookItem } from '@/store/books.store';
import {
  enhanceNoteWithAI,
  scanBookCoverWithAI,
  scanBookPageWithAI,
  type BookPageScanMode,
} from '@/services/aiEnhance.service';
import {
  BOOK_CATEGORIES,
  fetchFreeBooks,
  loadFreeBookPages,
  type BookCategoryId,
  type FreeBookSummary,
} from '@/services/booksApi';
import { toast } from '@/components/ui/Toast';

function readFileAsDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ dataUrl: String(reader.result || ''), mimeType: file.type || 'image/jpeg' });
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

function BookReader3D({ book, onClose }: { book: FreeBookSummary; onClose: () => void }) {
  const [pages, setPages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [flipDir, setFlipDir] = useState<'next' | 'prev' | null>(null);

  const [aiMode, setAiMode] = useState<'explain' | 'translate' | 'summarize'>('explain');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadFreeBookPages(book).then((p) => {
      if (!active) return;
      setPages(p);
      setPageIndex(0);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [book]);

  const goNext = () => {
    if (pageIndex >= pages.length - 1 || flipDir) return;
    setFlipDir('next');
    setAiResult(null);
    setTimeout(() => {
      setPageIndex((i) => Math.min(pages.length - 1, i + 1));
      setFlipDir(null);
    }, 480);
  };

  const goPrev = () => {
    if (pageIndex <= 0 || flipDir) return;
    setFlipDir('prev');
    setAiResult(null);
    setTimeout(() => {
      setPageIndex((i) => Math.max(0, i - 1));
      setFlipDir(null);
    }, 480);
  };

  const runAi = async (mode: 'explain' | 'translate' | 'summarize') => {
    setAiMode(mode);
    setAiLoading(true);
    try {
      const noteMode = mode === 'explain' ? 'polish' : mode === 'translate' ? 'translate' : 'summarize';
      const prefix =
        mode === 'explain'
          ? `Explain Page ${pageIndex + 1} of "${book.title}" clearly in simple terms:\n\n`
          : '';
      const res = await enhanceNoteWithAI(`${prefix}${pages[pageIndex] || ''}`, noteMode);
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
      <header className="h-14 px-3 border-b border-stone-800 flex items-center justify-between gap-2 shrink-0 safe-top">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-xl bg-stone-900 text-stone-200 text-xs font-medium flex items-center gap-1"
        >
          <X className="w-4 h-4" />
          <span>Close</span>
        </button>
        <div className="flex-1 min-w-0 text-center">
          <div className="text-xs font-semibold text-stone-100 truncate">{book.title}</div>
          <div className="text-[10px] text-stone-400 truncate">
            {book.author} • p. {pageIndex + 1}/{Math.max(1, pages.length)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => runAi('explain')}
          disabled={loading || aiLoading}
          className="px-3 py-1.5 rounded-xl bg-amber-500 text-stone-950 text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
        >
          {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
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
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-stone-400">
            <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
            <span className="text-xs">Opening 3D book...</span>
          </div>
        ) : (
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
                <span className="hidden md:inline">{nextText || '— End of preview —'}</span>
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
        )}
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
                  <Sparkles className="w-3 h-3" />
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
  const { books, addBook, updateProgress, deleteBook, addHighlight, removeHighlight } = useBooksStore();

  const [category, setCategory] = useState<BookCategoryId | 'shelf'>('trending');
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [freeBooks, setFreeBooks] = useState<FreeBookSummary[]>([]);
  const [loadingBooks, setLoadingBooks] = useState(true);
  const [readingBook, setReadingBook] = useState<FreeBookSummary | null>(null);

  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('250');
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(undefined);
  const [isScanningCover, setIsScanningCover] = useState(false);

  const [scanMode, setScanMode] = useState<BookPageScanMode>('summary');
  const [isScanningPage, setIsScanningPage] = useState(false);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const pageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (category === 'shelf') return;
    let active = true;
    setLoadingBooks(true);
    fetchFreeBooks(category, submittedQuery)
      .then((res) => {
        if (active) setFreeBooks(res);
      })
      .catch(() => {
        if (active) setFreeBooks([]);
      })
      .finally(() => {
        if (active) setLoadingBooks(false);
      });
    return () => {
      active = false;
    };
  }, [category, submittedQuery]);

  const activeBook: BookItem | undefined = books.find((b) => b.id === activeBookId);

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsScanningCover(true);
    try {
      const { dataUrl, mimeType } = await readFileAsDataUrl(file);
      setCoverDataUrl(dataUrl);
      const info = await scanBookCoverWithAI(dataUrl, mimeType);
      setTitle(info.title);
      setAuthor(info.author);
      setTotalPages(String(info.totalPages));
      toast('Book cover recognized!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not scan cover', 'error');
    } finally {
      setIsScanningCover(false);
    }
  };

  const handleAddBook = () => {
    if (!title.trim()) {
      toast('Enter a book title', 'info');
      return;
    }
    const id = addBook({
      title: title.trim(),
      author: author.trim() || 'Unknown Author',
      totalPages: Math.max(1, Number(totalPages) || 250),
      currentPage: 0,
      coverDataUrl,
    });
    setTitle('');
    setAuthor('');
    setTotalPages('250');
    setCoverDataUrl(undefined);
    setShowAddModal(false);
    setCategory('shelf');
    setActiveBookId(id);
    toast('Book added to shelf', 'success');
  };

  const handlePageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeBook) return;
    setIsScanningPage(true);
    try {
      const { dataUrl, mimeType } = await readFileAsDataUrl(file);
      const result = await scanBookPageWithAI(dataUrl, scanMode, mimeType);
      if (result) {
        addHighlight(activeBook.id, {
          page: activeBook.currentPage || undefined,
          text: result,
          mode: scanMode,
        });
        toast('Page scanned & saved', 'success');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to scan page', 'error');
    } finally {
      setIsScanningPage(false);
    }
  };

  if (activeBook) {
    const pct = activeBook.totalPages > 0
      ? Math.min(100, Math.round((activeBook.currentPage / activeBook.totalPages) * 100))
      : 0;

    return (
      <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="h-[52px] px-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveBookId(null)}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-tg-surface"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex-1 min-w-0 text-center">
              <div className="text-sm font-semibold truncate">{activeBook.title}</div>
              <div className="text-[11px] text-tg-text-hint truncate">{activeBook.author}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                deleteBook(activeBook.id);
                setActiveBookId(null);
                toast('Book removed', 'info');
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-tg-surface rounded-2xl p-4 border border-tg-border/25 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-tg-text">Reading Progress</span>
              <span className="text-tg-blue font-semibold">{pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-tg-bg overflow-hidden">
              <div className="h-full bg-tg-blue transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-tg-text-hint">Page:</span>
              <input
                type="number"
                min={0}
                max={activeBook.totalPages}
                value={activeBook.currentPage}
                onChange={(e) => updateProgress(activeBook.id, Number(e.target.value) || 0)}
                className="w-20 bg-tg-bg border border-tg-border/30 rounded-lg px-2 py-1 text-xs text-tg-text focus:outline-none"
              />
              <span className="text-tg-text-hint">/ {activeBook.totalPages}</span>
            </div>
          </div>

          <div className="bg-tg-surface rounded-2xl p-4 border border-tg-border/25 space-y-3">
            <div className="text-xs font-semibold text-tg-text">Snap Physical Page → AI</div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'summary', label: 'Summarize' },
                  { id: 'translate', label: 'Translate' },
                  { id: 'quote', label: 'Quote' },
                  { id: 'explain', label: 'Explain' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setScanMode(m.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                    scanMode === m.id
                      ? 'bg-tg-blue text-white'
                      : 'bg-tg-bg text-tg-text-hint hover:text-tg-text'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <input
              ref={pageInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePageFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={isScanningPage}
              onClick={() => pageInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isScanningPage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{isScanningPage ? 'Reading page with AI...' : 'Snap Page Photo'}</span>
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-tg-text-hint uppercase tracking-wider px-1">
              Saved Highlights ({activeBook.highlights.length})
            </div>
            {activeBook.highlights.map((h) => (
              <div key={h.id} className="bg-tg-surface rounded-xl p-3 border border-tg-border/20 space-y-2">
                <div className="flex items-center justify-between text-[10px] text-tg-text-hint">
                  <span className="uppercase font-semibold text-tg-blue">
                    {h.mode}{h.page ? ` • p.${h.page}` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(h.text);
                        toast('Copied', 'success');
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeHighlight(activeBook.id, h.id)}
                      className="text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-tg-text whitespace-pre-wrap leading-relaxed">{h.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      {/* Top Bar: Back + Search + Add Physical Book */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="px-3 py-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-tg-surface shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (category === 'shelf') setCategory('trending');
              setSubmittedQuery(searchInput.trim());
            }}
            className="flex-1 relative"
          >
            <Search className="w-3.5 h-3.5 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (!e.target.value.trim()) setSubmittedQuery('');
              }}
              placeholder="Search books, authors..."
              className="w-full bg-tg-surface border border-tg-border/25 rounded-xl pl-8 pr-3 py-1.5 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none"
            />
          </form>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center shrink-0"
            title="Add Physical Book"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Category Pills (Trending by default) */}
        <div className="px-3 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {BOOK_CATEGORIES.map((cat) => {
            const active = category === cat.id && !submittedQuery;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSubmittedQuery('');
                  setSearchInput('');
                  setCategory(cat.id);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active ? 'bg-tg-blue text-white' : 'bg-tg-surface text-tg-text-hint hover:text-tg-text'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCategory('shelf')}
            className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
              category === 'shelf' ? 'bg-tg-blue text-white' : 'bg-tg-surface text-tg-text-hint hover:text-tg-text'
            }`}
          >
            My Shelf ({books.length})
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-3.5 pb-24">
        {category === 'shelf' ? (
          books.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-tg-blue opacity-80" />
              <p className="text-xs text-tg-text-hint max-w-xs">
                Tap + to snap a physical book cover and track your reading.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {books.map((b) => {
                const pct = b.totalPages > 0 ? Math.min(100, Math.round((b.currentPage / b.totalPages) * 100)) : 0;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBookId(b.id)}
                    className="w-full bg-tg-surface rounded-2xl p-3 border border-tg-border/20 flex items-center gap-3 text-left"
                  >
                    {b.coverDataUrl ? (
                      <img src={b.coverDataUrl} alt={b.title} className="w-11 h-14 rounded-lg object-cover shrink-0" />
                    ) : (
                      <div className="w-11 h-14 rounded-lg bg-tg-blue/15 text-tg-blue flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-tg-text truncate">{b.title}</div>
                      <div className="text-[11px] text-tg-text-hint truncate">{b.author}</div>
                      <div className="flex items-center gap-2 pt-0.5">
                        <div className="flex-1 h-1.5 rounded-full bg-tg-bg overflow-hidden">
                          <div className="h-full bg-tg-blue" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px] text-tg-text-hint">
                          {b.currentPage}/{b.totalPages}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : loadingBooks ? (
          <div className="flex flex-col items-center justify-center py-20 gap-2 text-tg-text-hint">
            <Loader2 className="w-6 h-6 animate-spin text-tg-blue" />
            <span className="text-xs">Loading {submittedQuery ? `"${submittedQuery}"` : category} books...</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {freeBooks.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => setReadingBook(book)}
                className="group bg-tg-surface border border-tg-border/20 hover:border-tg-blue/50 rounded-2xl p-2 flex flex-col text-left transition-all"
              >
                <div className="aspect-[2/3] w-full rounded-xl overflow-hidden bg-tg-bg mb-2">
                  {book.coverUrl ? (
                    <img
                      src={book.coverUrl}
                      alt={book.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-tg-text-hint">
                      <BookOpen className="w-7 h-7" />
                    </div>
                  )}
                </div>
                <div className="text-xs font-semibold text-tg-text line-clamp-2 leading-snug">{book.title}</div>
                <div className="text-[10px] text-tg-text-hint truncate mt-0.5">{book.author}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {readingBook && <BookReader3D book={readingBook} onClose={() => setReadingBook(null)} />}

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-tg-surface rounded-2xl p-4 space-y-3 border border-tg-border/30">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Add Physical Book</span>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1 text-tg-text-hint">
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleCoverFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={isScanningCover}
              onClick={() => coverInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl bg-tg-blue/15 text-tg-blue text-xs font-semibold flex items-center justify-center gap-2"
            >
              {isScanningCover ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{isScanningCover ? 'Scanning cover...' : 'Snap Book Cover (Auto-Fill)'}</span>
            </button>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Book Title"
              className="w-full bg-tg-bg border border-tg-border/25 rounded-xl px-3 py-2 text-xs text-tg-text focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author"
                className="flex-1 bg-tg-bg border border-tg-border/25 rounded-xl px-3 py-2 text-xs text-tg-text focus:outline-none"
              />
              <input
                type="number"
                value={totalPages}
                onChange={(e) => setTotalPages(e.target.value)}
                placeholder="Pages"
                className="w-24 bg-tg-bg border border-tg-border/25 rounded-xl px-3 py-2 text-xs text-tg-text focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleAddBook}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-semibold"
            >
              Save to Shelf
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
