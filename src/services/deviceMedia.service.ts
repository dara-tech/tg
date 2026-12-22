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
  openSettings(): Promise<{ opened: boolean }>;
}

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
  const res = await fetch(Capacitor.convertFileSrc(info.uri));
  if (!res.ok) throw new Error('Could not read selected media');
  const blob = await res.blob();
  const type = info.mimeType || blob.type || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');
  return new File([blob], info.fileName || (asset.type === 'video' ? 'video.mp4' : 'photo.jpg'), { type });
}

export async function openAppSettings(): Promise<boolean> {
  try {
    const res = await PhotoLibrary.openSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}
