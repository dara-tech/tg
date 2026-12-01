import {
  getActiveDriveId,
  getConnectedDrives,
  uploadFileToDrive,
} from '@/features/drive/drive.service';

const BACKUP_KEYS = [
  'tg-ui',
  'tg-habit-saving',
  'tg-retention',
  'tg-app-manager',
  'tg-calendar-events',
];

export interface AppBackupPayload {
  version: number;
  exportedAt: string;
  data: Record<string, string>;
}

export function createBackupFile(): File {
  const data: Record<string, string> = {};
  if (typeof window !== 'undefined') {
    for (const key of BACKUP_KEYS) {
      const val = window.localStorage.getItem(key);
      if (val !== null) {
        data[key] = val;
      }
    }
  }
  const payload: AppBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  const dateStr = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  return new File([blob], `tg-backup-${dateStr}.json`, {
    type: 'application/json',
  });
}

export function downloadBackupLocally(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  URL.revokeObjectURL(url);
}

export async function backupToCloudStorage(): Promise<{
  mode: 'cloud' | 'local';
  driveName?: string;
  fileName: string;
}> {
  const file = createBackupFile();
  const drives = getConnectedDrives();
  const activeId = getActiveDriveId();
  const drive = drives.find((d) => d.id === activeId) || drives[0];

  if (drive && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    await uploadFileToDrive(
      drive,
      file,
      `App & Profile Backup (${new Date().toLocaleDateString()})`
    );
    return { mode: 'cloud', driveName: drive.name, fileName: file.name };
  }

  downloadBackupLocally(file);
  return { mode: 'local', fileName: file.name };
}

const LAST_BACKUP_KEY = 'tg-last-auto-backup';
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export async function runAutoBackupIfDue(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  const drives = getConnectedDrives();
  const activeId = getActiveDriveId();
  const drive = drives.find((d) => d.id === activeId) || drives[0];
  if (!drive) return false;

  const last = Number(window.localStorage.getItem(LAST_BACKUP_KEY) || '0');
  if (Date.now() - last < SIX_HOURS_MS) return false;

  try {
    const file = createBackupFile();
    await uploadFileToDrive(
      drive,
      file,
      `Auto Backup (${new Date().toLocaleString()})`
    );
    window.localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export async function restoreFromBackupFile(file: File): Promise<number> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<AppBackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('Invalid backup file format');
  }

  let restoredCount = 0;
  for (const [key, val] of Object.entries(parsed.data)) {
    if (BACKUP_KEYS.includes(key) && typeof val === 'string') {
      window.localStorage.setItem(key, val);
      restoredCount++;
    }
  }
  if (restoredCount === 0) {
    throw new Error('No recognizable settings found in backup');
  }
  return restoredCount;
}
