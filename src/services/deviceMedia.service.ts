import { Capacitor, registerPlugin } from '@capacitor/core';

export interface DeviceMediaAsset {
  id: string;
  type: 'photo' | 'video';
  width: number;
  height: number;
  /** Seconds; videos only. */
  duration: number;
  /** Milliseconds since epoch. */
  createdAt: number;
}

export type DeviceMediaPermission = 'authorized' | 'limited' | 'denied';

export interface DeviceMediaPage {
  status: DeviceMediaPermission;
  assets: DeviceMediaAsset[];
  hasMore: boolean;
}

export interface DeviceMediaFileInfo {
  uri: string;
  fileName: string;
  mimeType: string;
  size: number;
  type: 'photo' | 'video';
  width?: number;
  height?: number;
  duration?: number;
}

interface PhotoLibraryPlugin {
  saveImage(options: { base64: string; fileName: string }): Promise<{ saved: boolean }>;
  saveVideo(options: { base64: string; fileName: string }): Promise<{ saved: boolean }>;
  listMedia(options: { limit?: number; offset?: number }): Promise<DeviceMediaPage>;
  getThumbnails(options: { ids: string[]; size?: number }): Promise<{ thumbnails: Record<string, string> }>;
  getMediaFile(options: { id: string }): Promise<DeviceMediaFileInfo>;
  readMediaFile(options: { uri: string; offset?: number; length?: number }): Promise<MediaFileChunk>;
  openSettings(): Promise<{ opened: boolean }>;
}

interface MediaFileChunk {
  data: string;
  offset: number;
  size: number;
  done: boolean;
}

const FILE_CHUNK_BYTES = 2 * 1024 * 1024;

const PhotoLibrary = registerPlugin<PhotoLibraryPlugin>('PhotoLibrary');

export function hasNativePhotoLibrary(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PhotoLibrary');
  } catch {
    return false;
  }
}

export async function listDeviceMedia(limit = 60, offset = 0): Promise<DeviceMediaPage> {
  return PhotoLibrary.listMedia({ limit, offset });
}

export async function getDeviceThumbnails(ids: string[], size = 300): Promise<Record<string, string>> {
  const res = await PhotoLibrary.getThumbnails({ ids, size });
  return res?.thumbnails ?? {};
}

/** Copies the asset out of Photos into app cache and builds a File ready for the upload pipeline. */
export async function deviceMediaAssetToFile(asset: DeviceMediaAsset): Promise<File> {
  const info = await PhotoLibrary.getMediaFile({ id: asset.id });
  const parts: BlobPart[] = [];
  let offset = 0;
  for (let i = 0; i < 4096; i++) {
    const chunk = await PhotoLibrary.readMediaFile({ uri: info.uri, offset, length: FILE_CHUNK_BYTES });
    if (chunk.data) {
      const binary = atob(chunk.data);
      const bytes = new Uint8Array(binary.length);
      for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
      parts.push(bytes);
    }
    offset = chunk.offset;
    if (chunk.done || !chunk.data) break;
  }
  if (!parts.length) throw new Error('Could not read selected media');
  const type = info.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');
  return new File(parts, info.fileName || (asset.type === 'video' ? 'video.mp4' : 'photo.jpg'), { type });
}

export async function openAppSettings(): Promise<boolean> {
  try {
    const res = await PhotoLibrary.openSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}
