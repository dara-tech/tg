import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface BookHighlight {
  id: string;
  page?: number;
  text: string;
  mode: 'quote' | 'summary' | 'translate' | 'explain';
  createdAt: number;
}

export interface BookItem {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  coverDataUrl?: string;
  highlights: BookHighlight[];
  createdAt: number;
  updatedAt: number;
}

interface BooksState {
  books: BookItem[];
  addBook: (book: Omit<BookItem, 'id' | 'highlights' | 'createdAt' | 'updatedAt'>) => string;
  updateProgress: (id: string, currentPage: number) => void;
  deleteBook: (id: string) => void;
  addHighlight: (bookId: string, highlight: Omit<BookHighlight, 'id' | 'createdAt'>) => void;
  removeHighlight: (bookId: string, highlightId: string) => void;
}

export const useBooksStore = create<BooksState>()(
  persist(
    (set) => ({
      books: [],
      addBook: (book) => {
        const id = `book_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const now = Date.now();
        set((s) => ({
          books: [
            {
              ...book,
              id,
              highlights: [],
              createdAt: now,
              updatedAt: now,
            },
            ...s.books,
          ],
        }));
        return id;
      },
      updateProgress: (id, currentPage) =>
        set((s) => ({
          books: s.books.map((b) =>
            b.id === id
              ? {
                  ...b,
                  currentPage: Math.max(0, Math.min(currentPage, b.totalPages || currentPage)),
                  updatedAt: Date.now(),
                }
              : b
          ),
        })),
      deleteBook: (id) =>
        set((s) => ({
          books: s.books.filter((b) => b.id !== id),
        })),
      addHighlight: (bookId, highlight) =>
        set((s) => ({
          books: s.books.map((b) =>
            b.id === bookId
              ? {
                  ...b,
                  highlights: [
                    {
                      ...highlight,
                      id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                      createdAt: Date.now(),
                    },
                    ...b.highlights,
                  ],
                  updatedAt: Date.now(),
                }
              : b
          ),
        })),
      removeHighlight: (bookId, highlightId) =>
        set((s) => ({
          books: s.books.map((b) =>
            b.id === bookId
              ? {
                  ...b,
                  highlights: b.highlights.filter((h) => h.id !== highlightId),
                  updatedAt: Date.now(),
                }
              : b
          ),
        })),
    }),
    {
      name: 'tg-books-hub',
      version: 1,
    }
  )
);
