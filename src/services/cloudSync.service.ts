import { call as mtprotoCall } from '@/core/telegram/mtproto.client';

const SYNC_PREFIX_V1 = '[TG_WEB_SYNC_V1]';
const SYNC_PREFIX_V2 = '[TG_WEB_SYNC_V2]';
const LAST_SYNC_KEY = 'tg_cloud_sync_updated_at';
const LAST_HASH_KEY = 'tg_cloud_sync_hash';
const SYNC_FILE_NAME = 'tg-sync.json';

const EXCLUDED_PREFIXES = ['mtproto', 'tg_session', 'auth', 'dc'];

// Streak history holds private partner names and photo data that do not fit in a
// single Saved Messages payload. Leaving it out of cloud sync keeps stale snapshots
// from overwriting freshly saved local edits on reload.
const LOCAL_ONLY_PREFIXES = ['tg-retention'];

// v2 stores the whole snapshot as one JSON document in Saved Messages, so the old
// 4 KB single-message limit no longer applies. This is just a guard against
// runaway uploads (localStorage itself tops out around 5 MB of text).
const MAX_SYNC_BYTES = 8 * 1024 * 1024;
const UPLOAD_PART_SIZE = 512 * 1024;
const DOWNLOAD_PART_SIZE = 512 * 1024;
const HISTORY_LIMIT = 40;

interface RawDocument {
  id?: string | number;
  access_hash?: string;
  file_reference?: unknown;
  dc_id?: number;
  size?: string | number;
}

interface RawSyncMessage {
  id?: number;
  message?: string;
  media?: {
    _?: string;
    document?: RawDocument;
  };
}

interface CloudSnapshot {
  updatedAt?: number;
  v?: number;
  data?: Record<string, string>;
}

function isExcluded(key: string): boolean {
  const lower = key.toLowerCase();
  if (EXCLUDED_PREFIXES.some((p) => lower.startsWith(p))) return true;
  // MTProto session material (e.g. "2authKey", "2serverSalt", "defaultDcId", "timeOffset")
  // must never travel in sync snapshots.
  if (lower.includes('authkey') || lower.includes('serversalt')) return true;
  return lower === 'defaultdcid' || lower === 'timeoffset';
}

function isLocalOnly(key: string): boolean {
  const lower = key.toLowerCase();
  return LOCAL_ONLY_PREFIXES.some((p) => lower.startsWith(p));
}

function collectAppData(): Record<string, string> {
  const data: Record<string, string> = {};
  if (typeof localStorage === 'undefined') return data;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (key === LAST_SYNC_KEY || key === LAST_HASH_KEY) continue;
    if (isExcluded(key)) continue;
    if (isLocalOnly(key)) continue;
    const val = localStorage.getItem(key);
    if (val !== null && !val.includes('data:image')) {
      data[key] = val;
    }
  }
  return data;
}

function quickHash(str: string): string {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return String(h);
}

function toU8(input: unknown): Uint8Array {
  if (!input) return new Uint8Array();
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (Array.isArray(input)) return new Uint8Array(input);
  if (typeof input === 'object') {
    if ('data' in input && Array.isArray((input as { data?: unknown }).data)) {
      return new Uint8Array((input as { data: number[] }).data);
    }
    const values = Object.values(input as Record<string, number>).filter((v) => typeof v === 'number');
    return new Uint8Array(values);
  }
  return new Uint8Array();
}

function errorText(err: unknown): string {
  const e = err as { error_message?: string; message?: string };
  return String(e?.error_message ?? e?.message ?? err);
}

function mergeChunks(chunks: Uint8Array[], total: number): Uint8Array {
  const merged = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.byteLength;
  }
  return merged;
}

async function downloadSnapshotDocument(doc: RawDocument, messageId?: number): Promise<Uint8Array | null> {
  if (!doc?.id || !doc?.access_hash) return null;

  const fetchAll = async (fileRef: Uint8Array): Promise<Uint8Array | null> => {
    const location = {
      _: 'inputDocumentFileLocation',
      id: doc.id,
      access_hash: doc.access_hash,
      file_reference: fileRef,
      thumb_size: '',
    };
    const chunks: Uint8Array[] = [];
    let offset = 0;
    for (;;) {
      const res = await mtprotoCall<{ bytes?: Uint8Array }>(
        'upload.getFile',
        { location, offset, limit: DOWNLOAD_PART_SIZE },
        doc.dc_id ? { dcId: doc.dc_id } : undefined
      );
      const raw = res?.bytes;
      if (!raw || raw.byteLength === 0) break;
      const part = new Uint8Array(raw.byteLength);
      part.set(raw);
      chunks.push(part);
      offset += part.byteLength;
      if (part.byteLength < DOWNLOAD_PART_SIZE || offset > MAX_SYNC_BYTES) break;
    }
    if (!chunks.length) return null;
    return mergeChunks(chunks, offset);
  };

  try {
    return await fetchAll(toU8(doc.file_reference));
  } catch (err) {
    const msg = errorText(err);
    if (!messageId || !(msg.includes('FILE_REFERENCE') || msg.includes('FILEREF'))) return null;
    // Saved Messages documents get their file_reference refreshed on access; pull a fresh
    // one via messages.getMessages and retry once.
    try {
      const fresh = await mtprotoCall<{ messages?: RawSyncMessage[] }>('messages.getMessages', {
        id: [{ _: 'inputMessageID', id: messageId }],
      });
      const freshRef = toU8(fresh?.messages?.[0]?.media?.document?.file_reference);
      if (!freshRef.byteLength) return null;
      return await fetchAll(freshRef);
    } catch {
      return null;
    }
  }
}

async function readSnapshot(messages: RawSyncMessage[]): Promise<CloudSnapshot | null> {
  for (const m of messages) {
    const text = typeof m.message === 'string' ? m.message : '';
    if (text.startsWith(SYNC_PREFIX_V2)) {
      const doc = m.media?.document;
      if (!doc) continue;
      const bytes = await downloadSnapshotDocument(doc, m.id);
      if (!bytes) continue;
      try {
        const parsed = JSON.parse(new TextDecoder().decode(bytes)) as CloudSnapshot;
        if (parsed?.data && typeof parsed.updatedAt === 'number') return parsed;
      } catch {
        // corrupt snapshot — keep scanning older messages
      }
    } else if (text.startsWith(SYNC_PREFIX_V1)) {
      try {
        const parsed = JSON.parse(text.slice(SYNC_PREFIX_V1.length).trim()) as CloudSnapshot;
        if (parsed?.data && typeof parsed.updatedAt === 'number') return parsed;
      } catch {
        // ignore malformed legacy snapshot
      }
    }
  }
  return null;
}

export async function pullFromCloud(): Promise<{ restored: boolean; updatedAt?: number }> {
  try {
    const res = await mtprotoCall<{ messages?: RawSyncMessage[] }>('messages.getHistory', {
      peer: { _: 'inputPeerSelf' },
      offset_id: 0,
      offset_date: 0,
      add_offset: 0,
      limit: HISTORY_LIMIT,
      max_id: 0,
      min_id: 0,
      hash: 0,
    });

    const parsed = await readSnapshot(res?.messages || []);
    if (!parsed?.data || !parsed.updatedAt) return { restored: false };

    const localTs = Number(localStorage.getItem(LAST_SYNC_KEY) || '0');
    if (parsed.updatedAt <= localTs) {
      return { restored: false, updatedAt: localTs };
    }

    let restored = false;
    let restoredBank = false;
    for (const [k, v] of Object.entries(parsed.data)) {
      if (typeof v !== 'string') continue;
      if (isExcluded(k) || isLocalOnly(k)) continue;
      try {
        if (localStorage.getItem(k) !== v) {
          localStorage.setItem(k, v);
          restored = true;
          if (k === 'tg_bank_transactions_v1') restoredBank = true;
        }
      } catch {
        // quota or unavailable storage — skip this key and keep the rest restoring
      }
    }
    if (restoredBank) {
      // Restored bank data has to outrank the bank vault mirror on the next load.
      try {
        localStorage.setItem('tg_bank_data_at', String(Date.now()));
      } catch {}
    }
    try {
      localStorage.setItem(LAST_SYNC_KEY, String(parsed.updatedAt));
      localStorage.setItem(LAST_HASH_KEY, quickHash(JSON.stringify(parsed.data)));
    } catch {}
    return { restored, updatedAt: parsed.updatedAt };
  } catch {
    return { restored: false };
  }
}

function extractSentMessageId(res: unknown): number | undefined {
  const r = res as { id?: number; updates?: Array<Record<string, unknown>> } | null;
  if (!r) return undefined;
  if (typeof r.id === 'number') return r.id;
  for (const u of r.updates || []) {
    const message = u.message as { id?: number } | undefined;
    if (u._ === 'updateMessageID' && typeof u.id === 'number') return u.id;
    if (
      (u._ === 'updateNewMessage' || u._ === 'updateNewChannelMessage') &&
      typeof message?.id === 'number'
    ) {
      return message.id;
    }
  }
  return undefined;
}

async function sendSnapshotDocument(payload: Uint8Array, updatedAt: number): Promise<number | undefined> {
  const fileId = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
  const parts = Math.max(1, Math.ceil(payload.byteLength / UPLOAD_PART_SIZE));
  for (let i = 0; i < parts; i++) {
    const bytes = payload.subarray(i * UPLOAD_PART_SIZE, (i + 1) * UPLOAD_PART_SIZE);
    await mtprotoCall('upload.saveFilePart', { file_id: fileId, file_part: i, bytes });
  }

  const res = await mtprotoCall('messages.sendMedia', {
    peer: { _: 'inputPeerSelf' },
    media: {
      _: 'inputMediaUploadedDocument',
      file: { _: 'inputFile', id: fileId, parts, name: SYNC_FILE_NAME, md5_checksum: '' },
      mime_type: 'application/json',
      attributes: [{ _: 'documentAttributeFilename', file_name: SYNC_FILE_NAME }],
    },
    message: `${SYNC_PREFIX_V2} ${updatedAt}`,
    random_id: Math.floor(Math.random() * Number.MAX_SAFE_INTEGER),
  });
  return extractSentMessageId(res);
}

/** Removes older sync snapshots from Saved Messages so only the latest one remains. */
async function pruneOldSnapshots(keepId: number): Promise<void> {
  try {
    const res = await mtprotoCall<{ messages?: RawSyncMessage[] }>('messages.getHistory', {
      peer: { _: 'inputPeerSelf' },
      offset_id: 0,
      offset_date: 0,
      add_offset: 0,
      limit: 60,
      max_id: 0,
      min_id: 0,
      hash: 0,
    });
    const ids = (res?.messages || [])
      .filter(
        (m) =>
          typeof m.message === 'string' &&
          (m.message.startsWith(SYNC_PREFIX_V2) || m.message.startsWith(SYNC_PREFIX_V1))
      )
      .map((m) => m.id)
      .filter((id): id is number => typeof id === 'number' && id !== keepId);
    if (ids.length) {
      await mtprotoCall('messages.deleteMessages', { id: ids, revoke: true });
    }
  } catch {
    // pruning is best-effort; the next push cleans up again
  }
}

export async function pushToCloud(force = false): Promise<boolean> {
  try {
    const data = collectAppData();
    const serialized = JSON.stringify(data);
    const hash = quickHash(serialized);

    if (!force && localStorage.getItem(LAST_HASH_KEY) === hash) {
      return false;
    }

    const updatedAt = Date.now();
    const payload = new TextEncoder().encode(JSON.stringify({ updatedAt, v: 2, data }));
    if (payload.byteLength > MAX_SYNC_BYTES) {
      return false;
    }

    const sentId = await sendSnapshotDocument(payload, updatedAt);

    try {
      localStorage.setItem(LAST_SYNC_KEY, String(updatedAt));
      localStorage.setItem(LAST_HASH_KEY, hash);
    } catch {}
    if (sentId !== undefined) void pruneOldSnapshots(sentId);
    return true;
  } catch {
    return false;
  }
}
