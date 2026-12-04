'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Archive,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  Copy,
  FileText,
  Heading2,
  LayoutGrid,
  List,
  ListOrdered,
  Loader2,
  Pin,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { NoteColor, NoteItem, useNotesStore } from '@/store/notes.store';
import { enhanceNoteWithAI } from '@/services/aiEnhance.service';
import { toast } from '@/components/ui/Toast';

type FilterTab = 'all' | 'pinned' | 'checklists' | 'archived';

const COLOR_STYLES: Record<
  NoteColor,
  { card: string; dot: string; label: string }
> = {
  default: {
    card: 'bg-tg-surface border-tg-border/30',
    dot: 'bg-tg-text-hint/40',
    label: 'Default',
  },
  amber: {
    card: 'bg-amber-500/10 border-amber-500/25',
    dot: 'bg-amber-400',
    label: 'Amber',
  },
  emerald: {
    card: 'bg-emerald-500/10 border-emerald-500/25',
    dot: 'bg-emerald-400',
    label: 'Emerald',
  },
  sky: {
    card: 'bg-tg-blue/10 border-tg-blue/25',
    dot: 'bg-tg-blue',
    label: 'Blue',
  },
  rose: {
    card: 'bg-rose-500/10 border-rose-500/25',
    dot: 'bg-rose-400',
    label: 'Rose',
  },
  violet: {
    card: 'bg-violet-500/10 border-violet-500/25',
    dot: 'bg-violet-400',
    label: 'Violet',
  },
};

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export default function NotesScreen() {
  const router = useRouter();
  const {
    notes,
    addNote,
    updateNote,
    deleteNote,
    togglePin,
    toggleArchive,
    toggleChecklistItem,
    addChecklistItem,
    removeChecklistItem,
    getOrCreateDailyNote,
  } = useNotesStore();

  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [expandedNoteIds, setExpandedNoteIds] = useState<Record<string, boolean>>({});
  const toggleNoteExpand = (id: string) => {
    setExpandedNoteIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [newTagInput, setNewTagInput] = useState('');
  const [newCheckItemInput, setNewCheckItemInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(100);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => {
      if (!n.archived) n.tags.forEach((t) => set.add(t));
    });
    return Array.from(set).sort();
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (tab === 'archived') return n.archived;
        if (n.archived) return false;
        if (tab === 'pinned' && !n.pinned) return false;
        if (tab === 'checklists' && !n.isChecklist) return false;
        if (selectedTag && !n.tags.includes(selectedTag)) return false;
        if (!q) return true;
        const inTitle = n.title.toLowerCase().includes(q);
        const inContent = n.content.toLowerCase().includes(q);
        const inTags = n.tags.some((t) => t.toLowerCase().includes(q));
        const inChecklist = n.checklist.some((c) => c.text.toLowerCase().includes(q));
        return inTitle || inContent || inTags || inChecklist;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [notes, tab, selectedTag, query]);

  const visibleNotes = useMemo(
    () => filteredNotes.slice(0, visibleCount),
    [filteredNotes, visibleCount]
  );

  const hasMore = visibleCount < filteredNotes.length;

  useEffect(() => {
    setVisibleCount(100);
  }, [tab, selectedTag, query]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => prev + 100);
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId]
  );

  const handleCreateNote = (isChecklist = false) => {
    const created = addNote({ isChecklist });
    setActiveNoteId(created.id);
  };

  const handleOpenDaily = () => {
    const daily = getOrCreateDailyNote();
    setTab('all');
    setSelectedTag(null);
    setActiveNoteId(daily.id);
  };

  const handleAddTag = (note: NoteItem) => {
    const clean = newTagInput.trim().replace(/^#/, '').toLowerCase();
    if (!clean) return;
    if (!note.tags.includes(clean)) {
      updateNote(note.id, { tags: [...note.tags, clean] });
    }
    setNewTagInput('');
  };

  const handleAddChecklist = (note: NoteItem) => {
    if (!newCheckItemInput.trim()) return;
    addChecklistItem(note.id, newCheckItemInput);
    setNewCheckItemInput('');
  };

  const handleCopyNote = async (note: NoteItem) => {
    const body = note.isChecklist
      ? note.checklist.map((c) => `${c.done ? '[x]' : '[ ]'} ${c.text}`).join('\n')
      : note.content;
    const full = [note.title, body].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(full);
      setCopiedId(note.id);
      setTimeout(() => setCopiedId((prev) => (prev === note.id ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const appendSnippet = (note: NoteItem, snippet: string) => {
    const prefix = note.content && !note.content.endsWith('\n') ? '\n' : '';
    updateNote(note.id, { content: `${note.content}${prefix}${snippet}` });
  };

  const [showAiMenu, setShowAiMenu] = useState(false);
  const [aiPreview, setAiPreview] = useState<{
    mode: 'polish' | 'summarize' | 'todo' | 'translate';
    text: string;
  } | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const handleAiEnhance = async (mode: 'polish' | 'summarize' | 'todo' | 'translate') => {
    if (!activeNote || !activeNote.content.trim()) {
      toast('Write something in your note first', 'info');
      return;
    }
    const prompts: Record<typeof mode, string> = {
      polish: 'Fix grammar, spelling, and formatting cleanly. Return only the improved text:',
      summarize: 'Summarize this note into 3-5 concise bullet points:',
      todo: 'Extract actionable tasks from this note as a markdown checklist (- [ ] task):',
      translate: 'Translate this note between Khmer and English naturally. Return only the translation:',
    };
    setIsAiLoading(true);
    try {
      const result = await enhanceNoteWithAI(activeNote.content, mode);
      if (result) {
        setAiPreview({
          mode,
          text: mode === 'summarize' ? `${result}\n\n---\n${activeNote.content}` : result,
        });
        setShowAiMenu(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI unavailable right now';
      toast(msg, 'error');
    } finally {
      setIsAiLoading(false);
    }
  };

  if (activeNote) {
    const wordCount = activeNote.content.trim()
      ? activeNote.content.trim().split(/\s+/).length
      : 0;
    return (
      <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden select-none">
        {/* Editor Header */}
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="flex items-center justify-between px-3 h-12">
            <button
              type="button"
              onClick={() => setActiveNoteId(null)}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
              aria-label="Back to Notes"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => togglePin(activeNote.id)}
                className={`p-2 rounded-full transition-colors ${
                  activeNote.pinned
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'hover:bg-tg-bg-secondary text-tg-text-secondary'
                }`}
                title={activeNote.pinned ? 'Unpin' : 'Pin'}
              >
                <Pin className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateNote(activeNote.id, { isChecklist: !activeNote.isChecklist })
                }
                className={`p-2 rounded-full transition-colors ${
                  activeNote.isChecklist
                    ? 'bg-tg-blue/15 text-tg-blue'
                    : 'hover:bg-tg-bg-secondary text-tg-text-secondary'
                }`}
                title="Toggle Checklist Mode"
              >
                {activeNote.isChecklist ? (
                  <FileText className="w-4 h-4" />
                ) : (
                  <CheckSquare className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleCopyNote(activeNote)}
                className="p-2 rounded-full hover:bg-tg-bg-secondary text-tg-text-secondary transition-colors"
                title="Copy note"
              >
                {copiedId === activeNote.id ? (
                  <Check className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleArchive(activeNote.id);
                  setActiveNoteId(null);
                }}
                className="p-2 rounded-full hover:bg-tg-bg-secondary text-tg-text-secondary transition-colors"
                title={activeNote.archived ? 'Unarchive' : 'Archive'}
              >
                <Archive className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteNote(activeNote.id);
                  setActiveNoteId(null);
                }}
                className="p-2 rounded-full hover:bg-rose-500/15 text-rose-500 transition-colors"
                title="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveNoteId(null)}
                className="ml-1 px-3 py-1.5 rounded-full bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-all"
              >
                Done
              </button>
            </div>
          </div>
        </header>

        {/* Full-Page Editor Body */}
        <main className="flex-1 min-h-0 overflow-y-auto px-4 py-4 select-text">
          <div className="max-w-2xl w-full mx-auto space-y-4">
            <input
              type="text"
              value={activeNote.title}
              onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
              placeholder="Title"
              className="w-full bg-transparent text-xl font-bold text-tg-text focus:outline-none placeholder:text-tg-text-hint"
            />

            <div className="flex items-center justify-between text-[11px] text-tg-text-hint -mt-2">
              <span>Edited {formatRelativeTime(activeNote.updatedAt)}</span>
              {!activeNote.isChecklist && (
                <span>
                  {wordCount} {wordCount === 1 ? 'word' : 'words'} · {activeNote.content.length} chars
                </span>
              )}
            </div>

            {!activeNote.isChecklist && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                <button
                  type="button"
                  onClick={() => appendSnippet(activeNote, '## ')}
                  className="px-3 py-1 rounded-full bg-tg-surface border border-tg-border/30 text-[11px] font-semibold text-tg-text-secondary hover:text-tg-text flex items-center gap-1 shrink-0"
                >
                  <Heading2 className="w-3.5 h-3.5" />
                  <span>Heading</span>
                </button>
                <button
                  type="button"
                  onClick={() => appendSnippet(activeNote, '- ')}
                  className="px-3 py-1 rounded-full bg-tg-surface border border-tg-border/30 text-[11px] font-semibold text-tg-text-secondary hover:text-tg-text flex items-center gap-1 shrink-0"
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Bullet</span>
                </button>
                <button
                  type="button"
                  onClick={() => appendSnippet(activeNote, '1. ')}
                  className="px-3 py-1 rounded-full bg-tg-surface border border-tg-border/30 text-[11px] font-semibold text-tg-text-secondary hover:text-tg-text flex items-center gap-1 shrink-0"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                  <span>Numbered</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    appendSnippet(
                      activeNote,
                      `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — `
                    )
                  }
                  className="px-3 py-1 rounded-full bg-tg-surface border border-tg-border/30 text-[11px] font-semibold text-tg-text-secondary hover:text-tg-text shrink-0"
                >
                  + Time
                </button>
              </div>
            )}

            {activeNote.isChecklist ? (
              <div className="space-y-2.5">
                {activeNote.checklist.map((item) => (
                  <div key={item.id} className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => toggleChecklistItem(activeNote.id, item.id)}
                      className="rounded accent-tg-blue w-4 h-4"
                    />
                    <span
                      className={`flex-1 text-sm ${
                        item.done ? 'line-through text-tg-text-hint' : 'text-tg-text'
                      }`}
                    >
                      {item.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeChecklistItem(activeNote.id, item.id)}
                      className="p-1 text-tg-text-hint hover:text-rose-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newCheckItemInput}
                    onChange={(e) => setNewCheckItemInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklist(activeNote);
                      }
                    }}
                    placeholder="Add checklist item..."
                    className="flex-1 text-sm bg-tg-surface border border-tg-border/30 rounded-xl px-3 py-2 text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddChecklist(activeNote)}
                    className="px-3.5 py-2 rounded-full bg-tg-blue text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>
            ) : (
              <textarea
                value={activeNote.content}
                onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                placeholder="Write your note..."
                rows={14}
                className="w-full bg-transparent text-[15px] text-tg-text leading-relaxed resize-none focus:outline-none placeholder:text-tg-text-hint"
              />
            )}

            {/* Tags */}
            <div className="pt-3 border-t border-tg-border/15 space-y-2.5">
              {activeNote.tags.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeNote.tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-tg-surface border border-tg-border/30 text-tg-text-secondary"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() =>
                          updateNote(activeNote.id, {
                            tags: activeNote.tags.filter((x) => x !== t),
                          })
                        }
                        className="hover:text-rose-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-tg-text-hint" />
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag(activeNote);
                    }
                  }}
                  placeholder="Add tag (press Enter)"
                  className="flex-1 text-xs bg-transparent text-tg-text focus:outline-none placeholder:text-tg-text-hint"
                />
              </div>
            </div>
          </div>
        </main>


        {/* Bottom Color Picker & AI Footer (stays above keyboard) */}
        <div className="shrink-0 px-4 py-2.5 pb-[max(12px,env(safe-area-inset-bottom,0px))] border-t border-tg-border/20 bg-tg-bg/95 backdrop-blur-md space-y-2">
          {showAiMenu && (
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-1">
              {(
                [
                  { id: 'polish', label: 'Polish' },
                  { id: 'summarize', label: 'Summarize' },
                  { id: 'todo', label: 'To-Do' },
                  { id: 'translate', label: 'Translate' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isAiLoading}
                  onClick={() => handleAiEnhance(item.id)}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white shrink-0 disabled:opacity-50"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {(Object.keys(COLOR_STYLES) as NoteColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateNote(activeNote.id, { color: c })}
                  className={`w-6 h-6 rounded-full transition-transform ${COLOR_STYLES[c].dot} ${
                    activeNote.color === c
                      ? 'ring-2 ring-offset-2 ring-tg-blue ring-offset-tg-bg scale-110'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  title={COLOR_STYLES[c].label}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowAiMenu((v) => !v)}
              disabled={isAiLoading}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                showAiMenu ? 'bg-tg-blue text-white' : 'bg-white/10 text-white/85 hover:bg-white/15'
              }`}
            >
              {isAiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              <span>AI</span>
            </button>
          </div>
        </div>

        {/* AI Preview Modal */}
        {aiPreview && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-3xl bg-tg-bg-secondary border border-tg-border/25 shadow-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2481cc]" />
                  <h3 className="text-sm font-bold text-tg-text capitalize">
                    AI {aiPreview.mode} Preview
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAiPreview(null)}
                  className="w-8 h-8 rounded-full bg-tg-surface text-tg-text-hint flex items-center justify-center active:scale-95 transition-all"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-2xl bg-tg-bg border border-tg-border/20 p-3.5 text-xs text-tg-text whitespace-pre-wrap leading-relaxed select-text">
                {aiPreview.text}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAiPreview(null)}
                  className="flex-1 py-2.5 rounded-full bg-tg-surface border border-tg-border/25 text-tg-text text-xs font-bold active:scale-95 transition-all"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateNote(activeNote.id, { content: aiPreview.text });
                    setAiPreview(null);
                    toast('Note updated with AI', 'success');
                  }}
                  className="flex-1 py-2.5 rounded-full bg-[#2481cc] text-white text-xs font-bold active:scale-95 transition-all"
                >
                  Accept &amp; Replace
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden select-none">
      {/* Header (iOS / Telegram Navigation Bar) */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative flex items-center justify-between px-3 h-12">
          <button
            type="button"
            onClick={() => router.push('/tools')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10 cursor-pointer"
            aria-label="Back to Tools"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[15px] font-bold text-tg-text">Notes</span>
          </div>

          <div className="flex items-center gap-1.5 z-10">
            <button
              type="button"
              onClick={handleOpenDaily}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-blue flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
              aria-label="Open Today's Daily Note"
              title="Open Today's Daily Note"
            >
              <CalendarDays className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text-secondary hover:text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
              aria-label="Toggle view mode"
            >
              {viewMode === 'grid' ? (
                <List className="w-4 h-4" />
              ) : (
                <LayoutGrid className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Search & Filters */}
      <div className="shrink-0 max-w-2xl w-full mx-auto px-3.5 pt-3 pb-2 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, checklists, or #tags..."
            className="w-full bg-tg-surface border border-tg-border/30 rounded-xl pl-9 pr-8 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue transition-all"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'pinned', label: 'Pinned' },
              { id: 'checklists', label: 'Checklists' },
              { id: 'archived', label: 'Archived' },
            ] as { id: FilterTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSelectedTag(null);
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                tab === item.id && !selectedTag
                  ? 'bg-tg-blue text-white shadow-xs'
                  : 'bg-tg-surface border border-tg-border/30 text-tg-text-secondary hover:text-tg-text'
              }`}
            >
              {item.label}
            </button>
          ))}

          {allTags.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedTag((prev) => (prev === t ? null : t))}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                selectedTag === t
                  ? 'bg-tg-blue text-white shadow-xs'
                  : 'bg-tg-blue/10 text-tg-blue hover:bg-tg-blue/20'
              }`}
            >
              #{t}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Notes Content */}
      <main className="flex-1 min-h-0 overflow-y-auto px-3.5 pb-24">
        <div className="max-w-2xl w-full mx-auto pt-1">
          {filteredNotes.length === 0 ? (
            <div className="text-center py-16 px-4">
              <div className="w-12 h-12 rounded-2xl bg-tg-surface border border-tg-border/30 flex items-center justify-center mx-auto mb-3 shadow-xs">
                <FileText className="w-5 h-5 text-tg-blue" />
              </div>
              <p className="text-sm font-semibold text-tg-text">
                {query ? 'No matching notes found' : 'No notes yet'}
              </p>
              <p className="text-xs text-tg-text-hint mt-1">
                Tap + to capture a quick note, checklist, or open today&apos;s Daily Note.
              </p>
            </div>
          ) : (
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                  : 'flex flex-col gap-2.5'
              }
            >
              {visibleNotes.map((note) => {
                const style = COLOR_STYLES[note.color] ?? COLOR_STYLES.default;
                const doneCount = note.checklist.filter((c) => c.done).length;
                return (
                  <div
                    key={note.id}
                    onClick={() => setActiveNoteId(note.id)}
                    className={`group relative rounded-2xl border p-3.5 cursor-pointer transition-all active:scale-[0.99] shadow-xs ${style.card}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-[13.5px] text-tg-text leading-snug line-clamp-1">
                        {note.title || (note.isChecklist ? 'Untitled Checklist' : 'Untitled Note')}
                      </h2>
                      {note.pinned && (
                        <Pin className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                      )}
                    </div>

                    {note.isChecklist ? (
                      <div className="mt-2 space-y-1">
                        {note.checklist.slice(0, 4).map((item) => (
                          <div
                            key={item.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleChecklistItem(note.id, item.id);
                            }}
                            className="flex items-center gap-2 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => {}}
                              className="rounded border-tg-border accent-tg-blue"
                            />
                            <span
                              className={
                                item.done
                                  ? 'line-through text-tg-text-hint'
                                  : 'text-tg-text-secondary'
                              }
                            >
                              {item.text}
                            </span>
                          </div>
                        ))}
                        {note.checklist.length > 4 && (
                          <p className="text-[11px] text-tg-text-hint">
                            +{note.checklist.length - 4} more items
                          </p>
                        )}
                        {note.checklist.length > 0 && (
                          <p className="text-[11px] text-tg-text-hint pt-0.5">
                            {doneCount}/{note.checklist.length} done
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <p
                          className={`mt-1.5 text-xs text-tg-text-secondary whitespace-pre-line ${
                            expandedNoteIds[note.id] ? '' : 'line-clamp-4'
                          }`}
                        >
                          {note.content || 'Empty note'}
                        </p>
                        {(note.content.length > 140 || note.content.split('\n').length > 4) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleNoteExpand(note.id);
                            }}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-tg-blue"
                          >
                            <span>{expandedNoteIds[note.id] ? 'Show less' : 'Expand'}</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                expandedNoteIds[note.id] ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        {note.tags.slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="text-[10px] px-1.5 py-0.5 rounded-md bg-tg-bg-secondary text-tg-text-secondary font-medium"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                      <span className="text-[10px] text-tg-text-hint shrink-0">
                        {formatRelativeTime(note.updatedAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {hasMore && (
            <div ref={loadMoreRef} className="py-6 text-center text-xs text-tg-text-hint">
              Loading more ({visibleNotes.length} / {filteredNotes.length})...
            </div>
          )}
        </div>
      </main>

      {/* Floating Action Buttons */}
      <div className="fixed bottom-6 right-5 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={() => handleCreateNote(true)}
          className="h-11 px-3.5 rounded-full bg-tg-surface border border-tg-border/40 text-tg-text shadow-lg flex items-center gap-1.5 text-xs font-semibold hover:bg-tg-bg-secondary active:scale-95 transition-all cursor-pointer"
          title="New Checklist"
        >
          <CheckSquare className="w-4 h-4 text-tg-blue" />
          <span>Checklist</span>
        </button>
        <button
          type="button"
          onClick={() => handleCreateNote(false)}
          className="w-12 h-12 rounded-full bg-tg-blue hover:opacity-95 text-white shadow-lg flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          aria-label="New Note"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
