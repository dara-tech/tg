'use client';
import { format } from 'date-fns';
import type { StorageDrive, DriveFile, DriveStats, FileCategory } from './types';
import { isMTProtoConfigured, fetchRealHistory, uploadAndSendMedia, deleteRealMessages } from '@/services/telegram.real';
import { useDialogsStore } from '@/store/dialogs.store';

const DRIVES_STORAGE_KEY = 'tg_cloud_drives_v2';
const ACTIVE_DRIVE_ID_KEY = 'tg_active_cloud_drive_id_v2';
const FILES_CACHE_KEY_PREFIX = 'tg_drive_files_cache_v2_';

export function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function getFileCategory(extension: string): DriveFile['category'] {
  const ext = extension.toLowerCase().replace(/^\./, '');
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'json', 'md'].includes(ext)) {
    return 'documents';
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'svg', 'mp4', 'mov', 'webm', 'mkv', 'avi'].includes(ext)) {
    return 'media';
  }
  if (['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac', 'opus'].includes(ext)) {
    return 'audio';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'iso'].includes(ext)) {
    return 'archives';
  }
  return 'other';
}

const DEFAULT_STARTER_DRIVES: StorageDrive[] = [
  {
    id: 'primary-cloud-vault',
    name: 'Main Cloud Drive',
    description: 'Primary Unlimited Storage Bucket',
    isCustomChannel: false,
    avatarColor: 'bg-emerald-500',
    avatarLetters: 'MD',
    createdAt: Date.now() - 86400000 * 7,
  },
];

const SAMPLE_DEMO_FILES: DriveFile[] = [
  {
    id: 'demo-f1',
    messageId: 101,
    driveId: 'primary-cloud-vault',
    name: 'Quarterly_Financial_Report_2026.pdf',
    size: 4850000,
    sizeFormatted: '4.6 MB',
    extension: 'pdf',
    category: 'documents',
    mimeType: 'application/pdf',
    uploadedAt: Date.now() - 3600000 * 4,
    uploadedDateFormatted: 'Today, 4 hours ago',
  },
  {
    id: 'demo-f2',
    messageId: 102,
    driveId: 'primary-cloud-vault',
    name: 'Brand_Assets_Master_Pack.zip',
    size: 284000000,
    sizeFormatted: '270.8 MB',
    extension: 'zip',
    category: 'archives',
    mimeType: 'application/zip',
    uploadedAt: Date.now() - 86400000,
    uploadedDateFormatted: 'Yesterday',
  },
  {
    id: 'demo-f3',
    messageId: 103,
    driveId: 'primary-cloud-vault',
    name: 'Khmer_New_Year_Keynote.mp4',
    size: 890000000,
    sizeFormatted: '848.7 MB',
    extension: 'mp4',
    category: 'media',
    mimeType: 'video/mp4',
    uploadedAt: Date.now() - 86400000 * 2,
    uploadedDateFormatted: '2 days ago',
  },
  {
    id: 'demo-f4',
    messageId: 104,
    driveId: 'primary-cloud-vault',
    name: 'Voice_Memo_Strategy_Meeting.m4a',
    size: 15400000,
    sizeFormatted: '14.7 MB',
    extension: 'm4a',
    category: 'audio',
    mimeType: 'audio/mp4',
    uploadedAt: Date.now() - 86400000 * 3,
    uploadedDateFormatted: '3 days ago',
  },
  {
    id: 'demo-f5',
    messageId: 105,
    driveId: 'primary-cloud-vault',
    name: 'Customer_Ledger_Export.xlsx',
    size: 1250000,
    sizeFormatted: '1.2 MB',
    extension: 'xlsx',
    category: 'documents',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    uploadedAt: Date.now() - 86400000 * 5,
    uploadedDateFormatted: '5 days ago',
  },
];

export function getConnectedDrives(): StorageDrive[] {
  if (typeof window === 'undefined') return DEFAULT_STARTER_DRIVES;
  try {
    const raw = localStorage.getItem(DRIVES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(DRIVES_STORAGE_KEY, JSON.stringify(DEFAULT_STARTER_DRIVES));
      return DEFAULT_STARTER_DRIVES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_STARTER_DRIVES;
  } catch {
    return DEFAULT_STARTER_DRIVES;
  }
}

export function saveConnectedDrives(drives: StorageDrive[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DRIVES_STORAGE_KEY, JSON.stringify(drives));
  } catch (err) {
    console.error('Failed to save cloud drives:', err);
  }
}

export function getActiveDriveId(): string {
  if (typeof window === 'undefined') return DEFAULT_STARTER_DRIVES[0].id;
  try {
    const id = localStorage.getItem(ACTIVE_DRIVE_ID_KEY);
    return id || DEFAULT_STARTER_DRIVES[0].id;
  } catch {
    return DEFAULT_STARTER_DRIVES[0].id;
  }
}

export function setActiveDriveId(id: string) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACTIVE_DRIVE_ID_KEY, id);
  } catch (err) {
    console.error('Failed to set active drive id:', err);
  }
}

export function getAvailableTelegramChannels(): Array<{ id: string; title: string; accessHash?: string }> {
  const dialogs = useDialogsStore.getState().dialogs;
  return dialogs
    .filter((d) => d.peerType === 'channel' || d.id.startsWith('-100') || d.title.toLowerCase().includes('channel') || d.title.toLowerCase().includes('drive') || d.title.toLowerCase().includes('storage'))
    .map((d) => ({
      id: d.id,
      title: d.title || 'Storage Channel',
    }));
}

export function getCachedDriveFiles(driveId: string): DriveFile[] {
  if (typeof window === 'undefined') return SAMPLE_DEMO_FILES;
  try {
    const raw = localStorage.getItem(`${FILES_CACHE_KEY_PREFIX}${driveId}`);
    if (!raw) {
      if (driveId === DEFAULT_STARTER_DRIVES[0].id) {
        localStorage.setItem(`${FILES_CACHE_KEY_PREFIX}${driveId}`, JSON.stringify(SAMPLE_DEMO_FILES));
        return SAMPLE_DEMO_FILES;
      }
      return [];
    }
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveCachedDriveFiles(driveId: string, files: DriveFile[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${FILES_CACHE_KEY_PREFIX}${driveId}`, JSON.stringify(files));
  } catch (err) {
    console.error('Failed to cache drive files:', err);
  }
}

export async function fetchDriveFiles(drive: StorageDrive): Promise<DriveFile[]> {
  const cached = getCachedDriveFiles(drive.id);

  if (!isMTProtoConfigured() || !drive.isCustomChannel) {
    return cached;
  }

  try {
    const history = await fetchRealHistory(drive.id, 80, drive.accessHash || '0');
    const remoteFiles: DriveFile[] = [];

    for (const msg of history.messages) {
      const media = (msg as any).media;
      if (!media) continue;

      let name = '';
      let size = 0;
      let mimeType = 'application/octet-stream';

      if (media._ === 'messageMediaDocument' && media.document) {
        const doc = media.document;
        size = doc.size || 0;
        mimeType = doc.mime_type || 'application/octet-stream';
        const fnAttr = doc.attributes?.find((a: any) => a._ === 'documentAttributeFilename');
        name = fnAttr?.file_name || `file_${msg.id}.${mimeType.split('/')[1] || 'bin'}`;
      } else if (media._ === 'messageMediaPhoto' && media.photo) {
        name = `photo_${msg.id}_${format(new Date(msg.date * 1000), 'yyyyMMdd_HHmm')}.jpg`;
        size = 1500000;
        mimeType = 'image/jpeg';
      }

      if (!name) continue;

      const ext = name.split('.').pop() || '';
      remoteFiles.push({
        id: `msg-${msg.id}`,
        messageId: msg.id,
        driveId: drive.id,
        name,
        size,
        sizeFormatted: formatBytes(size),
        extension: ext,
        category: getFileCategory(ext),
        mimeType,
        uploadedAt: msg.date * 1000,
        uploadedDateFormatted: format(new Date(msg.date * 1000), 'MMM d, yyyy · HH:mm'),
        caption: (msg as any).message || '',
      });
    }

    if (remoteFiles.length > 0) {
      saveCachedDriveFiles(drive.id, remoteFiles);
      return remoteFiles;
    }

    return cached;
  } catch (err) {
    console.warn('Real channel history query fallback to cached drive files:', err);
    return cached;
  }
}

export async function uploadFileToDrive(
  drive: StorageDrive,
  file: File,
  caption = '',
  onProgress?: (pct: number) => void
): Promise<DriveFile> {
  const ext = file.name.split('.').pop() || '';
  const now = Date.now();

  const newDriveFile: DriveFile = {
    id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    messageId: Math.floor(Date.now() / 1000),
    driveId: drive.id,
    name: file.name,
    size: file.size,
    sizeFormatted: formatBytes(file.size),
    extension: ext,
    category: getFileCategory(ext),
    mimeType: file.type || 'application/octet-stream',
    uploadedAt: now,
    uploadedDateFormatted: 'Just now',
    caption,
  };

  if (isMTProtoConfigured() && drive.isCustomChannel) {
    try {
      const res = await uploadAndSendMedia(
        drive.id,
        file,
        caption,
        drive.accessHash || '0',
        true, // asDocument to keep 100% original uncompressed quality
        onProgress
      );
      if (res) {
        newDriveFile.messageId = res;
      }
    } catch (err) {
      console.warn('MTProto channel upload failed, saving file locally into drive bucket:', err);
    }
  }

  const existing = getCachedDriveFiles(drive.id);
  const updated = [newDriveFile, ...existing];
  saveCachedDriveFiles(drive.id, updated);
  return newDriveFile;
}

export async function deleteFileFromDrive(drive: StorageDrive, file: DriveFile): Promise<void> {
  if (isMTProtoConfigured() && drive.isCustomChannel && file.messageId) {
    try {
      await deleteRealMessages([file.messageId]);
    } catch (err) {
      console.warn('Failed to delete message from channel:', err);
    }
  }

  const existing = getCachedDriveFiles(drive.id);
  const updated = existing.filter((f) => f.id !== file.id);
  saveCachedDriveFiles(drive.id, updated);
}

export function calculateDriveStats(files: DriveFile[]): DriveStats {
  const totalFiles = files.length;
  let totalBytes = 0;
  let documentsCount = 0;
  let mediaCount = 0;
  let audioCount = 0;
  let archivesCount = 0;

  for (const f of files) {
    totalBytes += f.size || 0;
    if (f.category === 'documents') documentsCount++;
    else if (f.category === 'media') mediaCount++;
    else if (f.category === 'audio') audioCount++;
    else if (f.category === 'archives') archivesCount++;
  }

  return {
    totalFiles,
    totalBytes,
    totalBytesFormatted: formatBytes(totalBytes),
    documentsCount,
    mediaCount,
    audioCount,
    archivesCount,
  };
}
