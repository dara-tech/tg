import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME = 'tg-photo-library';
const DB_VERSION = 1;
export const PHOTO_LIBRARY_EVENT = 'tg-photo-library-sync';

export interface PhotoMeta {
  id: string;
  createdAt: number;
  width: number;
  height: number;
  thumb: string;
  filmSim: string;
  filmName: string;
  aspect: number;
  source: 'camera' | 'import';
  rollId?: string;
  rollFrame?: number;
  bracketGroupId?: string;
}

export interface NewPhoto {
  blob: Blob;
  width: number;
  height: number;
  filmSim?: string;
  filmName?: string;
  aspect?: number;
  source?: 'camera' | 'import';
  rollId?: string;
  rollFrame?: number;
  bracketGroupId?: string;
  createdAt?: number;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getPhotoDB(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('photos')) {
          const store = db.createObjectStore('photos', { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs', { keyPath: 'id' });
        }
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

function notifyLibraryChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PHOTO_LIBRARY_EVENT));
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = url;
  });
}

async function createThumb(blob: Blob, maxSize = 360): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return '';
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function addPhoto(input: NewPhoto): Promise<PhotoMeta> {
  const db = await getPhotoDB();
  const id = `ph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const thumb = await createThumb(input.blob);
  const meta: PhotoMeta = {
    id,
    createdAt: input.createdAt ?? Date.now(),
    width: input.width,
    height: input.height,
    thumb,
    filmSim: input.filmSim ?? 'none',
    filmName: input.filmName ?? 'Original',
    aspect: input.aspect ?? input.width / Math.max(1, input.height),
    source: input.source ?? 'camera',
    rollId: input.rollId,
    rollFrame: input.rollFrame,
    bracketGroupId: input.bracketGroupId,
  };
  await db.put('photos', meta);
  await db.put('blobs', { id, blob: input.blob });
  notifyLibraryChanged();
  return meta;
}

export async function listPhotos(): Promise<PhotoMeta[]> {
  try {
    const db = await getPhotoDB();
    const all = (await db.getAll('photos')) as PhotoMeta[];
    return all.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function getPhotoBlob(id: string): Promise<Blob | null> {
  try {
    const db = await getPhotoDB();
    const record = await db.get('blobs', id);
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deletePhoto(id: string): Promise<void> {
  try {
    const db = await getPhotoDB();
    const tx = db.transaction(['photos', 'blobs'], 'readwrite');
    await Promise.all([tx.objectStore('photos').delete(id), tx.objectStore('blobs').delete(id)]);
    await tx.done;
  } finally {
    notifyLibraryChanged();
  }
}

export async function getLatestPhoto(): Promise<PhotoMeta | null> {
  const photos = await listPhotos();
  return photos[0] ?? null;
}

export function subscribePhotos(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(PHOTO_LIBRARY_EVENT, callback);
  return () => window.removeEventListener(PHOTO_LIBRARY_EVENT, callback);
}
