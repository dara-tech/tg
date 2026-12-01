'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Archive,
  CalendarDays,
  CheckSquare,
  FileText,
  LayoutGrid,
  List,
  Pin,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { NoteColor, NoteItem, useNotesStore } from '@/store/notes.store';

type FilterTab = 'all' | 'pinned' | 'checklists' | 'archived';

const COLOR_STYLES: Record<
  NoteColor,
  { card: string; dot: string; label: string }
> = {
  default: {
    card: 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800',
    dot: 'bg-zinc-300 dark:bg-zinc-600',
    label: 'Default',
  },
  amber: {
    card: 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60',
    dot: 'bg-amber-400',
    label: 'Amber',
  },
  emerald: {
    card: 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60',
    dot: 'bg-emerald-400',
    label: 'Emerald',
  },
  sky: {
    card: 'bg-sky-50/90 dark:bg-sky-950/30 border-sky-200/80 dark:border-sky-800/60',
    dot: 'bg-sky-400',
    label: 'Sky',
  },
  rose: {
    card: 'bg-rose-50/90 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60',
    dot: 'bg-rose-400',
    label: 'Rose',
  },
  violet: {
    card: 'bg-violet-50/90 dark:bg-violet-950/30 border-violet-200/80 dark:border-violet-800/60',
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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [newTagInput, setNewTagInput] = useState('');
  const [newCheckItemInput, setNewCheckItemInput] = useState('');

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

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pb-24">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-zinc-50/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200/70 dark:border-zinc-800/70">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => router.back()}
              className="p-2 -ml-2 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70 transition-colors"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg font-bold tracking-tight flex items-center gap-1.5">
                Notes
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                  {notes.filter((n) => !n.archived).length}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleOpenDaily}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 transition-colors"
              title="Open Today's Daily Note"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Daily</span>
            </button>
            <button
              onClick={() => setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))}
              className="p-2 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70 transition-colors"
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

        {/* Search & Filters */}
        <div className="max-w-3xl mx-auto px-4 pb-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes, checklists, or #tags..."
              className="w-full pl-9 pr-9 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-4 h-4" />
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
                onClick={() => {
                  setTab(item.id);
                  setSelectedTag(null);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === item.id && !selectedTag
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-zinc-200/70 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-300/70 dark:hover:bg-zinc-700'
                }`}
              >
                {item.label}
              </button>
            ))}

            {allTags.map((t) => (
              <button
                key={t}
                onClick={() => setSelectedTag((prev) => (prev === t ? null : t))}
                className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1 transition-colors ${
                  selectedTag === t
                    ? 'bg-sky-500 text-white'
                    : 'bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20'
                }`}
              >
                <span>#{t}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Notes Grid / List */}
      <main className="max-w-3xl mx-auto px-4 pt-4">
        {filteredNotes.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-12 h-12 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/80 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-6 h-6 text-zinc-500" />
            </div>
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {query ? 'No matching notes found' : 'No notes yet'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Tap + to capture a quick note, checklist, or open today&apos;s Daily Note.
            </p>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                : 'flex flex-col gap-2.5'
            }
          >
            {filteredNotes.map((note) => {
              const style = COLOR_STYLES[note.color] ?? COLOR_STYLES.default;
              const doneCount = note.checklist.filter((c) => c.done).length;
              return (
                <div
                  key={note.id}
                  onClick={() => setActiveNoteId(note.id)}
                  className={`group relative rounded-2xl border p-3.5 cursor-pointer transition-all hover:shadow-sm ${style.card}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-sm leading-snug line-clamp-1">
                      {note.title || (note.isChecklist ? 'Untitled Checklist' : 'Untitled Note')}
                    </h2>
                    <div className="flex items-center gap-1 shrink-0">
                      {note.pinned && (
                        <Pin className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      )}
                    </div>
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
                            className="rounded border-zinc-300 dark:border-zinc-700 accent-sky-500"
                          />
                          <span
                            className={
                              item.done
                                ? 'line-through text-zinc-400'
                                : 'text-zinc-700 dark:text-zinc-200'
                            }
                          >
                            {item.text}
                          </span>
                        </div>
                      ))}
                      {note.checklist.length > 4 && (
                        <p className="text-[11px] text-zinc-400">
                          +{note.checklist.length - 4} more items
                        </p>
                      )}
                      {note.checklist.length > 0 && (
                        <p className="text-[11px] text-zinc-400 pt-1">
                          {doneCount}/{note.checklist.length} done
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-300 whitespace-pre-line line-clamp-4">
                      {note.content || 'Empty note'}
                    </p>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 flex-wrap">
                      {note.tags.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                    <span className="text-[10px] text-zinc-400 shrink-0">
                      {formatRelativeTime(note.updatedAt)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Action Buttons */}
      <div className="fixed bottom-6 right-5 z-30 flex items-center gap-2">
        <button
          onClick={() => handleCreateNote(true)}
          className="h-11 px-3.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg flex items-center gap-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title="New Checklist"
        >
          <CheckSquare className="w-4 h-4 text-sky-500" />
          <span>Checklist</span>
        </button>
        <button
          onClick={() => handleCreateNote(false)}
          className="w-12 h-12 rounded-full bg-sky-500 hover:bg-sky-600 text-white shadow-lg flex items-center justify-center transition-colors"
          aria-label="New Note"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>

      {/* Note Editor Modal */}
      {activeNote && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className={`w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border shadow-2xl max-h-[90vh] flex flex-col overflow-hidden ${
              COLOR_STYLES[activeNote.color]?.card ?? COLOR_STYLES.default.card
            }`}
          >
            {/* Editor Toolbar */}
            <div className="px-4 py-3 border-b border-black/5 dark:border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => togglePin(activeNote.id)}
                  className={`p-2 rounded-full transition-colors ${
                    activeNote.pinned
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500'
                  }`}
                  title={activeNote.pinned ? 'Unpin' : 'Pin'}
                >
                  <Pin className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    updateNote(activeNote.id, { isChecklist: !activeNote.isChecklist })
                  }
                  className={`p-2 rounded-full transition-colors ${
                    activeNote.isChecklist
                      ? 'bg-sky-500/15 text-sky-500'
                      : 'hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500'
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
                  onClick={() => {
                    toggleArchive(activeNote.id);
                    setActiveNoteId(null);
                  }}
                  className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500 transition-colors"
                  title={activeNote.archived ? 'Unarchive' : 'Archive'}
                >
                  <Archive className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    deleteNote(activeNote.id);
                    setActiveNoteId(null);
                  }}
                  className="p-2 rounded-full hover:bg-rose-500/15 text-rose-500 transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={() => setActiveNoteId(null)}
                className="px-3 py-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium"
              >
                Done
              </button>
            </div>

            {/* Editor Body */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                placeholder="Title"
                className="w-full bg-transparent text-base font-semibold focus:outline-none placeholder:text-zinc-400"
              />

              {activeNote.isChecklist ? (
                <div className="space-y-2">
                  {activeNote.checklist.map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => toggleChecklistItem(activeNote.id, item.id)}
                        className="rounded accent-sky-500"
                      />
                      <span
                        className={`flex-1 text-sm ${
                          item.done ? 'line-through text-zinc-400' : ''
                        }`}
                      >
                        {item.text}
                      </span>
                      <button
                        onClick={() => removeChecklistItem(activeNote.id, item.id)}
                        className="p-1 text-zinc-400 hover:text-rose-500"
                      >
                        <X className="w-3.5 h-3.5" />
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
                      className="flex-1 text-sm bg-black/5 dark:bg-white/5 rounded-xl px-3 py-1.5 focus:outline-none"
                    />
                    <button
                      onClick={() => handleAddChecklist(activeNote)}
                      className="px-3 py-1.5 rounded-xl bg-sky-500 text-white text-xs font-medium"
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
                  rows={8}
                  className="w-full bg-transparent text-sm leading-relaxed resize-none focus:outline-none placeholder:text-zinc-400"
                />
              )}

              {/* Tags */}
              <div className="pt-2 border-t border-black/5 dark:border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeNote.tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10"
                    >
                      #{t}
                      <button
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
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-zinc-400" />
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
                    className="flex-1 text-xs bg-transparent focus:outline-none placeholder:text-zinc-400"
                  />
                </div>
              </div>

              {/* Color Picker */}
              <div className="pt-2 flex items-center gap-2">
                {(Object.keys(COLOR_STYLES) as NoteColor[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => updateNote(activeNote.id, { color: c })}
                    className={`w-6 h-6 rounded-full ${COLOR_STYLES[c].dot} ${
                      activeNote.color === c
                        ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-zinc-100'
                        : ''
                    }`}
                    title={COLOR_STYLES[c].label}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
