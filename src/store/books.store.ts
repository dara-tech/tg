import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { openDB } from 'idb';

const DB_NAME = 'tg-books-db';
const STORE_NAME = 'books-store';
const PDF_STORE = 'pdf-files';

async function getBooksDb() {
  return openDB(DB_NAME, 2, {
    upgrade(d) {
      if (!d.objectStoreNames.contains(STORE_NAME)) d.createObjectStore(STORE_NAME);
      if (!d.objectStoreNames.contains(PDF_STORE)) d.createObjectStore(PDF_STORE);
    },
  });
}

export async function savePdfBytes(bookId: string, data: ArrayBuffer): Promise<void> {
  const db = await getBooksDb();
  await db.put(PDF_STORE, data, bookId);
}

export async function getPdfBytes(bookId: string): Promise<ArrayBuffer | null> {
  const db = await getBooksDb();
  return (await db.get(PDF_STORE, bookId)) ?? null;
}

export async function deletePdfBytes(bookId: string): Promise<void> {
  const db = await getBooksDb();
  await db.delete(PDF_STORE, bookId);
}

const idbStorage: StateStorage = {
  getItem: async (name) => {
    const db = await getBooksDb();
    return (await db.get(STORE_NAME, name)) ?? null;
  },
  setItem: async (name, value) => {
    const db = await getBooksDb();
    await db.put(STORE_NAME, value, name);
  },
  removeItem: async (name) => {
    const db = await getBooksDb();
    await db.delete(STORE_NAME, name);
  },
};

export interface UploadedBook {
  id: string;
  title: string;
  author: string;
  fileName: string;
  pages: string[];
  currentPage: number;
  coverDataUrl?: string;
  hasPdfBlob?: boolean;
  uploadedToDrive: boolean;
  createdAt: number;
}

interface BooksState {
  books: UploadedBook[];
  addBook: (book: Omit<UploadedBook, 'id' | 'createdAt'>) => string;
  updateProgress: (id: string, currentPage: number) => void;
  deleteBook: (id: string) => void;
}

export const useBooksStore = create<BooksState>()(
  persist(
    (set) => ({
      books: [],
      addBook: (book) => {
        const id = `book_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({
          books: [{ ...book, id, createdAt: Date.now() }, ...s.books],
        }));
        return id;
      },
      updateProgress: (id, currentPage) =>
        set((s) => ({
          books: s.books.map((b) =>
            b.id === id
              ? { ...b, currentPage: Math.max(0, Math.min(currentPage, Math.max(0, b.pages.length - 1))) }
              : b
          ),
        })),
      deleteBook: (id) => {
        deletePdfBytes(id).catch(() => {});
        set((s) => ({
          books: s.books.filter((b) => b.id !== id),
        }));
      },
    }),
    {
      name: 'tg-books-hub',
      version: 3,
      storage: createJSONStorage(() => idbStorage),
    }
  )
);
