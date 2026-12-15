'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Upload,
  X,
  Download,
  Send,
  Trash2,
  Image as ImageIcon,
  Camera,
  RefreshCw,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import {
  addPhoto,
  deletePhoto,
  getPhotoBlob,
  listPhotos,
  subscribePhotos,
  type PhotoMeta,
} from './photoLibrary.service';
import { uploadAndSendMedia } from '@/services/telegram.real';
import type { NormalizedDialog } from '@/store/dialogs.store';
import { TelegramShareSheet } from './components/TelegramShareSheet';

function formatPhotoDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function readFileDimensions(file: File): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(file);
    const dims = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dims;
  } catch {
    return { width: 1200, height: 1200 };
  }
}

export default function PhotosScreen() {
  const router = useRouter();
  const importInputRef = useRef<HTMLInputElement>(null);

  const [photos, setPhotos] = useState<PhotoMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewerMeta, setViewerMeta] = useState<PhotoMeta | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const viewerUrlRef = useRef<string | null>(null);
  const openSeqRef = useRef(0);
  const sendingRef = useRef(false);

  const refresh = useCallback(async () => {
    const list = await listPhotos();
    setPhotos(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    return subscribePhotos(() => {
      void refresh();
    });
  }, [refresh]);

  useEffect(() => {
    return () => {
      if (viewerUrlRef.current) URL.revokeObjectURL(viewerUrlRef.current);
    };
  }, []);

  const closeViewer = useCallback(() => {
    openSeqRef.current++;
    if (viewerUrlRef.current) {
      URL.revokeObjectURL(viewerUrlRef.current);
      viewerUrlRef.current = null;
    }
    setViewerUrl(null);
    setViewerMeta(null);
    setConfirmingDelete(false);
    setShareOpen(false);
  }, []);

  const openPhoto = useCallback(async (meta: PhotoMeta) => {
    const seq = ++openSeqRef.current;
    setViewerMeta(meta);
    setConfirmingDelete(false);
    setViewerLoading(true);
    if (viewerUrlRef.current) {
      URL.revokeObjectURL(viewerUrlRef.current);
      viewerUrlRef.current = null;
    }
    setViewerUrl(null);
    const blob = await getPhotoBlob(meta.id);
    if (seq !== openSeqRef.current) return;
    if (!blob) {
      toast('Photo file is missing', 'error');
      setViewerMeta(null);
      setViewerLoading(false);
      return;
    }
    const url = URL.createObjectURL(blob);
    viewerUrlRef.current = url;
    setViewerUrl(url);
    setViewerLoading(false);
  }, []);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    let added = 0;
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const { width, height } = await readFileDimensions(file);
      try {
        await addPhoto({
          blob: file,
          width,
          height,
          filmSim: 'none',
          filmName: 'Original',
          source: 'import',
        });
        added++;
      } catch {
        // skip unreadable file
      }
    }
    if (added > 0) toast(`${added} photo${added > 1 ? 's' : ''} added to Photos`, 'success');
    else toast('Could not import those files', 'error');
  };

  const handleDownload = async () => {
    if (!viewerMeta) return;
    const blob = await getPhotoBlob(viewerMeta.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Photo_${viewerMeta.filmName.replace(/\s+/g, '_')}_${viewerMeta.createdAt}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Photo saved to device', 'success');
  };

  const handleSendToTelegram = async (
    dialog: NormalizedDialog,
    asDocument: boolean,
    captionText: string
  ) => {
    if (!viewerMeta || sendingRef.current) return;
    sendingRef.current = true;
    setIsSending(true);
    try {
      const blob = await getPhotoBlob(viewerMeta.id);
      if (!blob) throw new Error('missing file');
      const filename = `Photo_${viewerMeta.filmName.replace(/\s+/g, '_')}_${viewerMeta.createdAt}.jpg`;
      const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
      await uploadAndSendMedia(
        dialog.id,
        file,
        dialog.accessHash || '0',
        captionText,
        asDocument
      );
      toast(`Sent to ${dialog.title}`, 'success');
      setShareOpen(false);
    } catch {
      toast('Failed to send photograph to Telegram', 'error');
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleDelete = async () => {
    if (!viewerMeta) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    const id = viewerMeta.id;
    await deletePhoto(id);
    closeViewer();
    toast('Photo deleted', 'info');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-tg-bg text-tg-text overflow-hidden">
      {/* Header */}
      <header className="shrink-0 px-3 pb-3 flex items-center gap-1 safe-top border-b border-tg-border/15">
        <button
          type="button"
          onClick={() => {
            if (window.history.length > 1) router.back();
            else router.push('/tools');
          }}
          aria-label="Back"
          className="w-10 h-10 rounded-full flex items-center justify-center text-tg-text active:bg-tg-surface transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-tg-text text-lg font-bold leading-tight">Photos</h1>
          <p className="text-tg-text-hint text-[11px]">
            {photos.length > 0 ? `${photos.length} photo${photos.length > 1 ? 's' : ''} · saved on this device` : 'Saved on this device'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          aria-label="Import photos"
          className="h-9 px-3 rounded-full bg-tg-surface border border-tg-border/40 text-tg-text text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>Import</span>
        </button>
        <button
          type="button"
          onClick={() => router.push('/camera')}
          aria-label="Open camera"
          className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
        >
          <Camera className="w-4 h-4" />
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleImport}
        />
      </header>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide">
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <RefreshCw className="w-5 h-5 text-tg-text-hint animate-spin" />
          </div>
        ) : photos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center px-8 text-center">
            <div className="w-16 h-16 rounded-full bg-tg-surface border border-tg-border/30 flex items-center justify-center mb-4">
              <ImageIcon className="w-7 h-7 text-tg-text-hint" />
            </div>
            <p className="text-tg-text text-sm font-semibold">No photos yet</p>
            <p className="text-tg-text-secondary text-xs mt-1.5 leading-relaxed max-w-[260px]">
              Photos you shoot in the Film Camera are saved here automatically.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => router.push('/camera')}
                className="h-10 px-4 rounded-xl bg-tg-blue text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Open Camera</span>
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-tg-surface border border-tg-border/40 text-tg-text text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Import</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1 p-1">
            {photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => void openPhoto(photo)}
                className="relative aspect-square rounded-xl overflow-hidden bg-tg-surface active:opacity-80 transition-opacity cursor-pointer"
                aria-label={`Photo ${photo.filmName}`}
              >
                {photo.thumb ? (
                  <img
                    src={photo.thumb}
                    alt={photo.filmName}
                    className="w-full h-full object-cover block"
                    loading="lazy"
                  />
                ) : (
                  <span className="w-full h-full flex items-center justify-center text-tg-text-hint">
                    <ImageIcon className="w-6 h-6" />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Full-screen viewer */}
      {viewerMeta && (
        <div className="fixed inset-0 z-[150] bg-black text-white flex flex-col select-none animate-in fade-in duration-150">
          <div
            className="shrink-0 px-3 pb-2 flex items-center justify-between"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 14px), 14px)' }}
          >
            <button
              type="button"
              onClick={closeViewer}
              aria-label="Close photo"
              className="w-10 h-10 rounded-full bg-white/10 border border-white/10 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center min-w-0 px-3">
              <p className="text-xs font-bold truncate">{viewerMeta.filmName}</p>
              <p className="text-[10px] text-white/50">{formatPhotoDate(viewerMeta.createdAt)}</p>
            </div>
            <div className="w-10 h-10" />
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center px-2">
            {viewerLoading || !viewerUrl ? (
              <RefreshCw className="w-6 h-6 text-white/50 animate-spin" />
            ) : (
              <img
                src={viewerUrl}
                alt={viewerMeta.filmName}
                className="max-w-full max-h-full object-contain block"
              />
            )}
          </div>

          <div
            className="shrink-0 px-6 pt-3 flex items-center justify-center gap-3"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 16px), 16px)' }}
          >
            {confirmingDelete ? (
              <>
                <span className="text-xs text-white/70 mr-1">Delete this photo?</span>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="h-11 px-4 rounded-full bg-white/10 text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="h-11 px-4 rounded-full bg-[#FF453A] text-white text-xs font-bold active:scale-95 transition-all cursor-pointer"
                >
                  Delete
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="flex-1 max-w-[130px] h-11 rounded-full bg-white/10 border border-white/10 flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-95 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="flex-1 max-w-[130px] h-11 rounded-full bg-[#0088cc] flex items-center justify-center gap-1.5 text-xs font-semibold active:scale-95 transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4 fill-current -ml-0.5" />
                  <span>Send</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  aria-label="Delete photo"
                  className="w-11 h-11 rounded-full bg-white/10 border border-white/10 flex items-center justify-center text-[#FF453A] active:scale-95 transition-all cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <TelegramShareSheet
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        onSendToChat={handleSendToTelegram}
        isSending={isSending}
        previewUrl={viewerUrl}
      />
    </div>
  );
}
