import { enhanceNoteWithAI } from './aiEnhance.service';

export interface FreeBookSummary {
  id: number;
  title: string;
  author: string;
  coverUrl: string;
  subjects: string[];
  description?: string;
  previewLink?: string;
}

export const BOOK_CATEGORIES = [
  { id: 'trending', label: 'Trending', topic: 'bestseller' },
  { id: 'fiction', label: 'Fiction', topic: 'fiction' },
  { id: 'science', label: 'Science', topic: 'science' },
  { id: 'philosophy', label: 'Philosophy', topic: 'philosophy' },
  { id: 'history', label: 'History', topic: 'history' },
  { id: 'business', label: 'Business', topic: 'business' },
  { id: 'adventure', label: 'Adventure', topic: 'adventure' },
  { id: 'romance', label: 'Romance', topic: 'romance' },
] as const;

export type BookCategoryId = (typeof BOOK_CATEGORIES)[number]['id'];

export async function fetchFreeBooks(category: BookCategoryId, searchQuery: string): Promise<FreeBookSummary[]> {
  const cat = BOOK_CATEGORIES.find((c) => c.id === category);
  const q = searchQuery.trim() || cat?.topic || 'bestseller';

  const res = await fetch(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20`
  );
  if (!res.ok) {
    throw new Error(`Google Books error (${res.status})`);
  }

  const data = await res.json();
  const items = Array.isArray(data.items) ? data.items : [];

  return items.map((item: any, idx: number) => {
    const info = item.volumeInfo || {};
    const thumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '';
    return {
      id: idx + 1,
      title: info.title || 'Untitled',
      author: Array.isArray(info.authors) ? info.authors[0] : 'Unknown Author',
      coverUrl: thumb.replace('http://', 'https://'),
      subjects: Array.isArray(info.categories) ? info.categories.slice(0, 3) : [],
      description: info.description ? String(info.description) : undefined,
      previewLink: info.previewLink ? String(info.previewLink) : undefined,
    };
  });
}

export async function loadFreeBookPages(book: FreeBookSummary): Promise<string[]> {
  try {
    const aiText = await enhanceNoteWithAI(
      `You know the book "${book.title}" by ${book.author} well.
${book.description ? `Context: ${book.description.slice(0, 600)}\n` : ''}
Write an 8-page readable book edition covering the full arc of "${book.title}".
Separate each page with "---PAGE---".
Each page should be 2-3 rich, engaging paragraphs (around 120-180 words per page):
Page 1: Introduction & Hook
Page 2: Background & Core Premise
Page 3: Key Concept / Turning Point 1
Page 4: Key Concept / Turning Point 2
Page 5: Key Concept / Turning Point 3
Page 6: Deepest Insight / Climax
Page 7: Practical Lessons & Takeaways
Page 8: Conclusion & Final Reflection`,
      'polish'
    );
    const split = aiText
      .split(/---PAGE---/i)
      .map((p) => p.trim())
      .filter(Boolean);
    if (split.length >= 2) return split;
  } catch {
    // Fallback if no API key
  }

  return [
    `${book.title}\nby ${book.author}\n\n${book.description || 'Swipe left or tap Next to explore this book.'}`,
    `Categories:\n\n${book.subjects.map((s) => `• ${s}`).join('\n') || '• General'}`,
    `Tap "Explain" at the top right on any page to get an instant AI breakdown or translation.`,
  ];
}
