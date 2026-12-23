import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { openDB } from 'idb';

const DB_NAME = 'tg-calendar-vault';
const STORE = 'snapshots';
const ROW = 'events';
const FILE_PATH = 'tg-calendar-events.json';
const READ_TIMEOUT_MS = 3000;

/** Age of the volatile copy, written beside the events so a reader can pick the fresher source. */
export const EVENTS_STAMP_KEY = 'tg_calendar_events_at';

export function readLocalEventsStamp(): number {
  try {
    return Number(localStorage.getItem(EVENTS_STAMP_KEY)) || 0;
  } catch {
    return 0;
  }
}

export interface CalendarSnapshot {
  at: number;
  events: unknown[];
}

function hasFilesystem(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Filesystem');
  } catch {
    return false;
  }
}

async function idbWrite(snapshot: CalendarSnapshot): Promise<boolean> {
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

async function idbRead(): Promise<CalendarSnapshot | null> {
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

async function fileWrite(snapshot: CalendarSnapshot): Promise<boolean> {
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

async function fileRead(): Promise<CalendarSnapshot | null> {
  try {
    const res = await Filesystem.readFile({ path: FILE_PATH, directory: Directory.Documents, encoding: Encoding.UTF8 });
    const parsed: unknown = JSON.parse(String(res.data));
    return isSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isSnapshot(value: unknown): value is CalendarSnapshot {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<CalendarSnapshot>;
  return typeof row.at === 'number' && Array.isArray(row.events);
}

/**
 * Calendar web storage is not durable on some iOS launches, so every write is mirrored to a copy
 * the app owns: the document directory on native plus IndexedDB for browser and webview evictions.
 * The caller's timestamp is carried so a reader can tell the two copies apart by age, not by size.
 */
export function mirrorCalendarEvents(events: unknown[], at = Date.now()): Promise<boolean> {
  const snapshot: CalendarSnapshot = { at, events };
  const jobs = [idbWrite(snapshot)];
  if (hasFilesystem()) jobs.push(fileWrite(snapshot));
  return Promise.all(jobs).then((settled) => settled.some(Boolean));
}

/**
 * The newest mirrored state, or null when nothing usable was ever mirrored.
 * Restricted webviews can stall an IndexedDB open, so the read is capped to keep boot-up moving.
 */
export function readMirroredSnapshot(): Promise<CalendarSnapshot | null> {
  const find = async (): Promise<CalendarSnapshot | null> => {
    const sources = [await idbRead()];
    if (hasFilesystem()) sources.push(await fileRead());
    const newest = sources.filter(isSnapshot).sort((a, b) => b.at - a.at)[0];
    return newest && newest.events.length > 0 ? newest : null;
  };
  return Promise.race([
    find().catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
  ]);
}

export async function readMirroredEvents(): Promise<unknown[] | null> {
  const newest = await readMirroredSnapshot();
  return newest ? newest.events : null;
}
