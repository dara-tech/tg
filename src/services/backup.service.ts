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

export async function runAutoBackupIfDue(): Promise<void> {
  try {
    if (typeof window === 'undefined') return;
    const enabled = localStorage.getItem('tg_auto_backup_enabled') === 'true';
    if (!enabled) return;
    const last = Number(localStorage.getItem('tg_last_auto_backup') || '0');
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    if (Date.now() - last < ONE_DAY_MS) return;
    await backupToCloudStorage();
    localStorage.setItem('tg_last_auto_backup', String(Date.now()));
  } catch {
    // ignore auto-backup errors
  }
}
