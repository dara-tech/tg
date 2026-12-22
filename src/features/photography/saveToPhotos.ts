import { Capacitor, registerPlugin } from '@capacitor/core';

interface PhotoLibraryPlugin {
  saveImage(options: { base64: string; fileName: string }): Promise<{ saved: boolean }>;
  saveVideo(options: { base64: string; fileName: string }): Promise<{ saved: boolean }>;
}

const PhotoLibrary = registerPlugin<PhotoLibraryPlugin>('PhotoLibrary');

export type SavePhotoResult = 'saved' | 'shared' | 'downloaded' | 'cancelled' | 'failed';

export function extensionForBlob(blob: Blob): string {
  switch (blob.type) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/heic':
      return 'heic';
    case 'image/heif':
      return 'heif';
    case 'image/gif':
      return 'gif';
    default:
      return 'jpg';
  }
}

function hasNativePhotoLibrary(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PhotoLibrary');
  } catch {
    return false;
  }
}

export function canAutoSaveToPhotos(): boolean {
  return hasNativePhotoLibrary();
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image data'));
    reader.readAsDataURL(blob);
  });
}

async function saveViaNativePlugin(blob: Blob, fileName: string): Promise<boolean> {
  if (!hasNativePhotoLibrary()) return false;
  const base64 = await blobToBase64(blob);
  const result = blob.type.startsWith('video/')
    ? await PhotoLibrary.saveVideo({ base64, fileName })
    : await PhotoLibrary.saveImage({ base64, fileName });
  return Boolean(result?.saved);
}

export async function autoSavePhotoToPhotos(blob: Blob, fileName: string): Promise<boolean> {
  try {
    return await saveViaNativePlugin(blob, fileName);
  } catch (err) {
    console.warn('[photo-save] Automatic save to Photos failed:', err);
    return false;
  }
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function savePhotoToDevice(
  blob: Blob,
  fileName: string,
  title = 'Save photo'
): Promise<SavePhotoResult> {
  if (hasNativePhotoLibrary()) {
    try {
      if (await saveViaNativePlugin(blob, fileName)) return 'saved';
    } catch (err) {
      console.warn('[photo-save] Native save failed, trying share sheet:', err);
    }
  }

  const file = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({ files: [file], title });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return 'cancelled';
        console.warn('[photo-save] Share sheet failed, falling back to download:', err);
      }
    }
  } catch {
    // ignore canShare errors and fall through to download
  }

  try {
    triggerDownload(blob, fileName);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

export function savePhotoToastMessage(
  result: SavePhotoResult
): { message: string; type: 'success' | 'info' | 'error' } | null {
  switch (result) {
    case 'saved':
      return { message: 'Saved to Photos', type: 'success' };
    case 'shared':
      return { message: 'Photo saved via share sheet', type: 'success' };
    case 'downloaded':
      return { message: 'Photo downloaded', type: 'success' };
    case 'cancelled':
      return null;
    case 'failed':
      return { message: 'Could not save photo', type: 'error' };
  }
}
