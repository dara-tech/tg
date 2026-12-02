import { enhanceNoteWithAI } from './aiEnhance.service';

export interface FreeBookSummary {
  id: number;
  title: string;
  author: string;
  coverUrl: string;
  subjects: string[];
  downloadCount: number;
  textUrl?: string;
}

export const BOOK_CATEGORIES = [
  { id: 'trending', label: 'Trending', topic: '' },
  { id: 'fiction', label: 'Fiction', topic: 'fiction' },
  { id: 'science', label: 'Science', topic: 'science' },
  { id: 'philosophy', label: 'Philosophy', topic: 'philosophy' },
  { id: 'history', label: 'History', topic: 'history' },
  { id: 'business', label: 'Business', topic: 'economics' },
  { id: 'adventure', label: 'Adventure', topic: 'adventure' },
  { id: 'romance', label: 'Romance', topic: 'romance' },
] as const;

export type BookCategoryId = (typeof BOOK_CATEGORIES)[number]['id'];

export async function fetchFreeBooks(category: BookCategoryId, searchQuery: string): Promise<FreeBookSummary[]> {
  const q = searchQuery.trim() || (category === 'trending' ? 'bestseller' : category);

  // 1. Google Books API (fast globally, no key required for basic search)
  const gbController = new AbortController();
  const gbTimer = setTimeout(() => gbController.abort(), 5000);
  try {
    const gbRes = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20`,
      { signal: gbController.signal }
    );
    clearTimeout(gbTimer);
    if (gbRes.ok) {
      const gbData = await gbRes.json();
      const items = Array.isArray(gbData.items) ? gbData.items : [];
      if (items.length > 0) {
        return items.map((item: any, idx: number) => {
          const info = item.volumeInfo || {};
          const thumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '';
          return {
            id: idx + 200000,
            title: info.title || 'Untitled',
            author: Array.isArray(info.authors) ? info.authors[0] : 'Unknown Author',
            coverUrl: thumb.replace('http://', 'https://'),
            subjects: Array.isArray(info.categories)
              ? info.categories.slice(0, 3)
              : info.description
                ? [String(info.description).slice(0, 180)]
                : [],
            downloadCount: info.ratingsCount || 0,
          };
        });
      }
    }
  } catch {
    clearTimeout(gbTimer);
  }

  // 2. Gutendex fallback (full-text public domain books)
  const params = new URLSearchParams();
  if (searchQuery.trim()) {
    params.set('search', searchQuery.trim());
  } else {
    const cat = BOOK_CATEGORIES.find((c) => c.id === category);
    if (cat && cat.topic) {
      params.set('topic', cat.topic);
    } else {
      params.set('sort', 'popular');
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`https://gutendex.com/books?${params.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`Gutendex ${res.status}`);
    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];

    return results.map((b: any) => {
      const formats = b.formats || {};
      const textUrl =
        formats['text/plain; charset=utf-8'] ||
        formats['text/plain; charset=us-ascii'] ||
        formats['text/plain'] ||
        undefined;

      return {
        id: b.id,
        title: b.title || 'Untitled',
        author: b.authors?.[0]?.name || 'Unknown Author',
        coverUrl: formats['image/jpeg'] || '',
        subjects: Array.isArray(b.subjects) ? b.subjects.slice(0, 3) : [],
        downloadCount: b.download_count || 0,
        textUrl,
      };
    });
  } catch {
    clearTimeout(timer);
    // Fallback to Open Library (with 5s timeout)
    const olController = new AbortController();
    const olTimer = setTimeout(() => olController.abort(), 5000);
    try {
      const q = searchQuery.trim() || (category === 'trending' ? 'bestseller' : category);
      const olRes = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=20`,
        { signal: olController.signal }
      );
      clearTimeout(olTimer);
      if (!olRes.ok) throw new Error('OpenLibrary failed');
      const olData = await olRes.json();
      const docs = Array.isArray(olData.docs) ? olData.docs : [];
      if (docs.length > 0) {
        return docs.map((d: any, idx: number) => ({
          id: idx + 100000,
          title: d.title || 'Untitled',
          author: d.author_name?.[0] || 'Unknown Author',
          coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
          subjects: Array.isArray(d.subject) ? d.subject.slice(0, 3) : [],
          downloadCount: d.edition_count || 0,
        }));
      }
    } catch {
      clearTimeout(olTimer);
    }

    // Instant offline/fallback catalog so UI never gets stuck
    return FALLBACK_BOOKS.filter((b) =>
      searchQuery.trim()
        ? b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          b.author.toLowerCase().includes(searchQuery.toLowerCase())
        : true
    );
  }
}

const FALLBACK_BOOKS: FreeBookSummary[] = [
  {
    id: 1342,
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    coverUrl: 'https://covers.openlibrary.org/b/id/8231856-M.jpg',
    subjects: ['Fiction', 'Romance', 'Classic'],
    downloadCount: 52000,
    textUrl: 'https://www.gutenberg.org/files/1342/1342-0.txt',
  },
  {
    id: 84,
    title: 'Frankenstein',
    author: 'Mary Shelley',
    coverUrl: 'https://covers.openlibrary.org/b/id/12752071-M.jpg',
    subjects: ['Science Fiction', 'Classic'],
    downloadCount: 41000,
    textUrl: 'https://www.gutenberg.org/files/84/84-0.txt',
  },
  {
    id: 1661,
    title: 'The Adventures of Sherlock Holmes',
    author: 'Arthur Conan Doyle',
    coverUrl: 'https://covers.openlibrary.org/b/id/10521270-M.jpg',
    subjects: ['Mystery', 'Fiction', 'Adventure'],
    downloadCount: 38000,
    textUrl: 'https://www.gutenberg.org/files/1661/1661-0.txt',
  },
  {
    id: 2701,
    title: 'Moby-Dick',
    author: 'Herman Melville',
    coverUrl: 'https://covers.openlibrary.org/b/id/7222246-M.jpg',
    subjects: ['Adventure', 'Classic'],
    downloadCount: 29000,
    textUrl: 'https://www.gutenberg.org/files/2701/2701-0.txt',
  },
  {
    id: 11,
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    coverUrl: 'https://covers.openlibrary.org/b/id/10527843-M.jpg',
    subjects: ['Fantasy', 'Fiction'],
    downloadCount: 35000,
    textUrl: 'https://www.gutenberg.org/files/11/11-0.txt',
  },
  {
    id: 2680,
    title: 'Meditations',
    author: 'Marcus Aurelius',
    coverUrl: 'https://covers.openlibrary.org/b/id/8235116-M.jpg',
    subjects: ['Philosophy', 'History'],
    downloadCount: 27000,
    textUrl: 'https://www.gutenberg.org/files/2680/2680-0.txt',
  },
];

async function buildFallbackPages(book: FreeBookSummary): Promise<string[]> {
  try {
    const aiText = await enhanceNoteWithAI(
      `Create a 4-page readable book guide for "${book.title}" by ${book.author}.
Separate each page with "---PAGE---".
Page 1: Engaging Introduction & What the Book Is About.
Page 2: Core Themes & Main Story/Arguments.
Page 3: Top 3 Key Lessons & Takeaways.
Page 4: Practical Reflection & How to Apply It.`,
      'polish'
    );
    const split = aiText
      .split(/---PAGE---/i)
      .map((p) => p.trim())
      .filter(Boolean);
    if (split.length >= 2) return split;
  } catch {
    // Fallback if no API key or offline
  }

  return [
    `${book.title}\nby ${book.author}\n\nSwipe left or tap Next to explore this book's themes and takeaways.`,
    `Topics & Themes:\n\n${book.subjects.map((s) => `• ${s}`).join('\n') || '• Classic Literature & Ideas'}`,
    `AI Companion Ready\n\nTap "Explain" at the top right on any page to get an instant AI breakdown or translation.`,
  ];
}

export async function loadFreeBookPages(book: FreeBookSummary): Promise<string[]> {
  if (!book.textUrl) {
    return await buildFallbackPages(book);
  }

  try {
    let raw = '';
    const proxyRes = await fetch(`/api/book-text?url=${encodeURIComponent(book.textUrl)}`);
    if (proxyRes.ok) {
      raw = await proxyRes.text();
    } else {
      const directRes = await fetch(book.textUrl);
      if (!directRes.ok) throw new Error('Fetch failed');
      raw = await directRes.text();
    }
    const cleaned = raw.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

    const startMarker = '*** START OF';
    const startIdx = cleaned.indexOf(startMarker);
    const content = startIdx !== -1 ? cleaned.slice(cleaned.indexOf('\n', startIdx) + 1).trim() : cleaned;

    const words = content.split(/\s+/);
    const pages: string[] = [];
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).length > 900) {
        pages.push(current.trim());
        current = w;
        if (pages.length >= 120) break;
      } else {
        current += (current ? ' ' : '') + w;
      }
    }
    if (current.trim()) pages.push(current.trim());
    return pages.length > 0 ? pages : await buildFallbackPages(book);
  } catch {
    return await buildFallbackPages(book);
  }
}
