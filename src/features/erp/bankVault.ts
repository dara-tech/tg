import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { openDB } from 'idb';
import type { BankTransaction, StatementMetadata } from './BankTransactionsModal';

const DB_NAME = 'tg-bank-vault';
const STORE = 'snapshots';
const ROW = 'bank';
const FILE_PATH = 'tg-bank-data.json';
const READ_TIMEOUT_MS = 3000;

export const BANK_STORAGE_KEY = 'tg_bank_transactions_v1';
export const BANK_META_KEY = 'tg_bank_statement_meta_v1';
/** Age of the localStorage copy, compared with the mirrored copy to pick the fresher source. */
const BANK_STAMP_KEY = 'tg_bank_data_at';

export interface BankSnapshot {
  at: number;
  transactions: BankTransaction[];
  meta: StatementMetadata | null;
}

export interface BankState extends BankSnapshot {
  source: 'local' | 'vault';
}

function hasFilesystem(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Filesystem');
  } catch {
    return false;
  }
}

function isSnapshot(value: unknown): value is BankSnapshot {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<BankSnapshot>;
  return typeof row.at === 'number' && Array.isArray(row.transactions);
}

async function idbWrite(snapshot: BankSnapshot): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = await openDB(DB_NAME, 1, {
      upgrade(d) {
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
      },
    });
    try {
      await db.put(STORE, snapshot, ROW);
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

async function idbRead(): Promise<BankSnapshot | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDB(DB_NAME, 1, {
      upgrade(d) {
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
      },
    });
    try {
      const row = await db.get(STORE, ROW);
      return isSnapshot(row) ? row : null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

async function idbClear(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openDB(DB_NAME, 1, {
      upgrade(d) {
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
      },
    });
    try {
      await db.delete(STORE, ROW);
    } finally {
      db.close();
    }
  } catch {}
}

async function fileWrite(snapshot: BankSnapshot): Promise<boolean> {
  try {
    await Filesystem.writeFile({
      path: FILE_PATH,
      data: JSON.stringify(snapshot),
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return true;
  } catch {
    return false;
  }
}

async function fileRead(): Promise<BankSnapshot | null> {
  try {
    const res = await Filesystem.readFile({ path: FILE_PATH, directory: Directory.Documents, encoding: Encoding.UTF8 });
    const parsed: unknown = JSON.parse(String(res.data));
    return isSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function mirrorBankData(snapshot: BankSnapshot): Promise<boolean> {
  const jobs = [idbWrite(snapshot)];
  if (hasFilesystem()) jobs.push(fileWrite(snapshot));
  return Promise.all(jobs).then((settled) => settled.some(Boolean));
}

function readMirroredBankSnapshot(): Promise<BankSnapshot | null> {
  const find = async (): Promise<BankSnapshot | null> => {
    const sources = [await idbRead()];
    if (hasFilesystem()) sources.push(await fileRead());
    return sources.filter(isSnapshot).sort((a, b) => b.at - a.at)[0] ?? null;
  };
  return Promise.race([
    find().catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
  ]);
}

function readLocalSnapshot(): BankSnapshot {
  let transactions: BankTransaction[] = [];
  let meta: StatementMetadata | null = null;
  let at = 0;
  try {
    const raw = localStorage.getItem(BANK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) transactions = parsed as BankTransaction[];
    }
  } catch {}
  try {
    const raw = localStorage.getItem(BANK_META_KEY);
    if (raw) meta = JSON.parse(raw) as StatementMetadata;
  } catch {}
  try {
    at = Number(localStorage.getItem(BANK_STAMP_KEY)) || 0;
  } catch {}
  return { at, transactions, meta };
}

function writeLocalSnapshot(snapshot: BankSnapshot): boolean {
  try {
    localStorage.setItem(BANK_STORAGE_KEY, JSON.stringify(snapshot.transactions));
    if (snapshot.meta) localStorage.setItem(BANK_META_KEY, JSON.stringify(snapshot.meta));
    else localStorage.removeItem(BANK_META_KEY);
    localStorage.setItem(BANK_STAMP_KEY, String(snapshot.at));
    return true;
  } catch {
    // The webview's localStorage quota is shared with the rest of the app and statements outgrow
    // it quickly, so a failed cache write must never fail the save itself.
    return false;
  }
}

/**
 * Newest bank state across the localStorage cache and the vault, or null when nothing was saved.
 * The winning copy is backfilled to the other side so both converge.
 */
export async function loadBankState(): Promise<BankState | null> {
  const local = readLocalSnapshot();
  const mirrored = await readMirroredBankSnapshot();
  const localHasData = local.transactions.length > 0;
  if (mirrored && mirrored.transactions.length > 0 && (!localHasData || mirrored.at > local.at)) {
    writeLocalSnapshot(mirrored);
    return { ...mirrored, source: 'vault' };
  }
  if (localHasData) {
    if (!mirrored || mirrored.at < local.at) void mirrorBankData(local);
    return { ...local, source: 'local' };
  }
  return null;
}

/**
 * Bank transactions are mirrored to IndexedDB (plus the document directory on native), matching
 * the calendar vault; localStorage stays a best-effort cache for the synchronous readers.
 * Pass meta = undefined to keep whatever metadata is already stored.
 */
export async function saveBankData(
  transactions: BankTransaction[],
  meta?: StatementMetadata | null
): Promise<{ local: boolean; durable: boolean }> {
  let resolvedMeta = meta;
  if (resolvedMeta === undefined) {
    resolvedMeta = readLocalSnapshot().meta ?? (await readMirroredBankSnapshot())?.meta ?? null;
  }
  const snapshot: BankSnapshot = { at: Date.now(), transactions, meta: resolvedMeta };
  const local = writeLocalSnapshot(snapshot);
  const durable = await mirrorBankData(snapshot);
  return { local, durable };
}

export async function clearBankVault(): Promise<void> {
  try {
    localStorage.removeItem(BANK_STORAGE_KEY);
    localStorage.removeItem(BANK_META_KEY);
    localStorage.removeItem(BANK_STAMP_KEY);
  } catch {}
  await idbClear();
  if (hasFilesystem()) {
    try {
      await Filesystem.deleteFile({ path: FILE_PATH, directory: Directory.Documents });
    } catch {}
  }
}
