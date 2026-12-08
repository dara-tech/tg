import { call as mtprotoCall } from '@/core/telegram/mtproto.client';

const SYNC_PREFIX = '[TG_WEB_SYNC_V1]';
const LAST_SYNC_KEY = 'tg_cloud_sync_updated_at';
const LAST_HASH_KEY = 'tg_cloud_sync_hash';

const EXCLUDED_PREFIXES = ['mtproto', 'tg_session', 'auth', 'dc'];

function collectAppData(): Record<string, string> {
  const data: Record<string, string> = {};
  if (typeof localStorage === 'undefined') return data;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (key === LAST_SYNC_KEY || key === LAST_HASH_KEY) continue;
    if (EXCLUDED_PREFIXES.some((p) => key.toLowerCase().startsWith(p))) continue;
    const val = localStorage.getItem(key);
    if (val !== null && val.length < 3800 && !val.includes('data:image')) {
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

export async function pullFromCloud(): Promise<{ restored: boolean; updatedAt?: number }> {
  try {
    const res = await mtprotoCall<{ messages?: Array<{ message?: string }> }>('messages.getHistory', {
      peer: { _: 'inputPeerSelf' },
      offset_id: 0,
      offset_date: 0,
      add_offset: 0,
      limit: 20,
      max_id: 0,
      min_id: 0,
      hash: 0,
    });

    const messages: Array<{ message?: string }> = res?.messages || [];
    const syncMsg = messages.find(
      (m) => typeof m.message === 'string' && m.message.startsWith(SYNC_PREFIX)
    );
    if (!syncMsg?.message) return { restored: false };

    const jsonStr = syncMsg.message.slice(SYNC_PREFIX.length).trim();
    const parsed = JSON.parse(jsonStr) as { updatedAt?: number; data?: Record<string, string> };
    if (!parsed?.data || !parsed.updatedAt) return { restored: false };

    const localTs = Number(localStorage.getItem(LAST_SYNC_KEY) || '0');
    if (parsed.updatedAt <= localTs) {
      return { restored: false, updatedAt: localTs };
    }

    for (const [k, v] of Object.entries(parsed.data)) {
      if (typeof v === 'string') {
        localStorage.setItem(k, v);
      }
    }
    localStorage.setItem(LAST_SYNC_KEY, String(parsed.updatedAt));
    localStorage.setItem(LAST_HASH_KEY, quickHash(JSON.stringify(parsed.data)));
    return { restored: true, updatedAt: parsed.updatedAt };
  } catch {
    return { restored: false };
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
    const payload = `${SYNC_PREFIX}\n${JSON.stringify({ updatedAt, data })}`;
    if (payload.length > 4000) {
      return false;
    }

    const randomId = Math.floor(Math.random() * 1e15);
    await mtprotoCall('messages.sendMessage', {
      peer: { _: 'inputPeerSelf' },
      message: payload,
      random_id: randomId,
    });

    localStorage.setItem(LAST_SYNC_KEY, String(updatedAt));
    localStorage.setItem(LAST_HASH_KEY, hash);
    return true;
  } catch {
    return false;
  }
}
