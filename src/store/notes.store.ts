import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type NoteColor = 'default' | 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  color: NoteColor;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  isChecklist: boolean;
  checklist: ChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

interface NotesState {
  notes: NoteItem[];
  addNote: (partial?: Partial<Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>>) => NoteItem;
  updateNote: (id: string, patch: Partial<Omit<NoteItem, 'id' | 'createdAt'>>) => void;
  deleteNote: (id: string) => void;
  togglePin: (id: string) => void;
  toggleArchive: (id: string) => void;
  toggleChecklistItem: (noteId: string, itemId: string) => void;
  addChecklistItem: (noteId: string, text: string) => void;
  removeChecklistItem: (noteId: string, itemId: string) => void;
  getOrCreateDailyNote: () => NoteItem;
}

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const todayLabel = () => {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const useNotesStore = create<NotesState>()(
  persist(
    (set, get) => ({
      notes: [],

      addNote: (partial) => {
        const now = new Date().toISOString();
        const note: NoteItem = {
          id: makeId(),
          title: partial?.title ?? '',
          content: partial?.content ?? '',
          color: partial?.color ?? 'default',
          tags: partial?.tags ?? [],
          pinned: partial?.pinned ?? false,
          archived: partial?.archived ?? false,
          isChecklist: partial?.isChecklist ?? false,
          checklist: partial?.checklist ?? [],
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ notes: [note, ...s.notes] }));
        return note;
      },

      updateNote: (id, patch) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
          ),
        })),

      deleteNote: (id) =>
        set((s) => ({
          notes: s.notes.filter((n) => n.id !== id),
        })),

      togglePin: (id) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id ? { ...n, pinned: !n.pinned, updatedAt: new Date().toISOString() } : n
          ),
        })),

      toggleArchive: (id) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id
              ? { ...n, archived: !n.archived, pinned: false, updatedAt: new Date().toISOString() }
              : n
          ),
        })),

      toggleChecklistItem: (noteId, itemId) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === noteId
              ? {
                  ...n,
                  checklist: n.checklist.map((item) =>
                    item.id === itemId ? { ...item, done: !item.done } : item
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : n
          ),
        })),

      addChecklistItem: (noteId, text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === noteId
              ? {
                  ...n,
                  checklist: [...n.checklist, { id: makeId(), text: trimmed, done: false }],
                  updatedAt: new Date().toISOString(),
                }
              : n
          ),
        }));
      },

      removeChecklistItem: (noteId, itemId) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === noteId
              ? {
                  ...n,
                  checklist: n.checklist.filter((item) => item.id !== itemId),
                  updatedAt: new Date().toISOString(),
                }
              : n
          ),
        })),

      getOrCreateDailyNote: () => {
        const title = `Daily Note · ${todayLabel()}`;
        const existing = get().notes.find((n) => n.title === title && !n.archived);
        if (existing) return existing;
        return get().addNote({
          title,
          content: '',
          tags: ['daily'],
          color: 'sky',
          pinned: true,
        });
      },
    }),
    {
      name: 'tg-notes-store',
    }
  )
);
