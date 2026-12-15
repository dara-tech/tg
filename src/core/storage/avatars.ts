import type { IDBPDatabase } from 'idb';
import { getDB } from './database';

interface StoredAvatar {
  key: string;
  blob: Blob;
  savedAt: number;
}

const MAX_STORED_AVATARS = 300;
let writeCount = 0;

export async function getStoredAvatar(key: string): Promise<Blob | null> {
  try {
    const db = await getDB();
    const record = (await db.get('avatars', key)) as StoredAvatar | undefined;
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function putStoredAvatar(key: string, blob: Blob): Promise<void> {
  try {
    const db = await getDB();
    await db.put('avatars', { key, blob, savedAt: Date.now() } satisfies StoredAvatar);
    writeCount += 1;
    if (writeCount % 25 === 0) void pruneAvatars(db);
  } catch {
    // IndexedDB unavailable (private mode / quota) — fall back to memory cache only
  }
}

async function pruneAvatars(db: IDBPDatabase): Promise<void> {
  try {
    const count = await db.count('avatars');
    if (count <= MAX_STORED_AVATARS) return;
    const all = (await db.getAll('avatars')) as StoredAvatar[];
    all.sort((a, b) => a.savedAt - b.savedAt);
    const excess = all.slice(0, count - MAX_STORED_AVATARS);
    const tx = db.transaction('avatars', 'readwrite');
    for (const item of excess) void tx.store.delete(item.key);
    await tx.done;
  } catch {
    // pruning is best-effort
  }
}
