import { openDB } from 'idb';

const DB_NAME = 'tg-retention-db';
const STORE_NAME = 'photos';

async function getDb() {
  return openDB(DB_NAME, 1, {
    upgrade(d) {
      if (!d.objectStoreNames.contains(STORE_NAME)) d.createObjectStore(STORE_NAME);
    },
  });
}

export async function putRetentionPhoto(id: string, dataUrl: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.put(STORE_NAME, dataUrl, id);
}

export async function getAllRetentionPhotos(): Promise<Record<string, string>> {
  if (typeof indexedDB === 'undefined') return {};
  const db = await getDb();
  const keys = await db.getAllKeys(STORE_NAME);
  const values = await db.getAll(STORE_NAME);
  const map: Record<string, string> = {};
  keys.forEach((key, i) => {
    const value = values[i];
    if (typeof key === 'string' && typeof value === 'string') map[key] = value;
  });
  return map;
}

export async function deleteRetentionPhoto(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.delete(STORE_NAME, id);
}
