export type FileCategory = 'all' | 'documents' | 'media' | 'audio' | 'archives';

export interface StorageDrive {
  id: string; // Channel ID or 'default'
  accessHash?: string;
  name: string;
  description?: string;
  isCustomChannel: boolean;
  avatarColor?: string;
  avatarLetters?: string;
  createdAt: number;
  totalFiles?: number;
  totalBytes?: number;
}

export interface DriveFile {
  id: string;
  messageId: number;
  driveId: string;
  name: string;
  size: number; // in bytes
  sizeFormatted: string;
  extension: string; // e.g. 'pdf', 'mp4', 'zip'
  category: 'documents' | 'media' | 'audio' | 'archives' | 'other';
  mimeType: string;
  uploadedAt: number;
  uploadedDateFormatted: string;
  previewUrl?: string;
  caption?: string;
  downloadUrl?: string;
}

export interface DriveStats {
  totalFiles: number;
  totalBytes: number;
  totalBytesFormatted: string;
  documentsCount: number;
  mediaCount: number;
  audioCount: number;
  archivesCount: number;
}
