'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Upload,
  X,
  Check,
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
import { extensionForBlob, savePhotoToDevice, savePhotoToastMessage } from './saveToPhotos';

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
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const viewerUrlRef = useRef<string | null>(null);
  const openSeqRef = useRef(0);
  const sendingRef = useRef(false);

  const refresh = useCallback(async () => {
    const list = await listPhotos();
    setPhotos(list);
    setLoading(false);
    if (list.length === 0) {
      setSelecting(false);
      setConfirmingBulkDelete(false);
    }
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(list.map((p) => p.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (valid.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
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
    if (!blob) {
      toast('Photo not found in library', 'error');
      return;
    }
    const fileName = `Photo_${viewerMeta.filmName.replace(/\s+/g, '_')}_${viewerMeta.createdAt}.${extensionForBlob(blob)}`;
    const result = await savePhotoToDevice(blob, fileName, 'Save photo');
    const feedback = savePhotoToastMessage(result);
    if (feedback) toast(feedback.message, feedback.type);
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

  const exitSelection = useCallback(() => {
    setSelecting(false);
    setSelectedIds(new Set());
    setConfirmingBulkDelete(false);
  }, []);

  const toggleSelected = (id: string) => {
    setConfirmingBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected = photos.length > 0 && selectedIds.size === photos.length;

  const toggleSelectAll = () => {
    setConfirmingBulkDelete(false);
    setSelectedIds(allSelected ? new Set() : new Set(photos.map((p) => p.id)));
  };

  const handleBulkDelete = async () => {
    if (deleting) return;
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    if (!confirmingBulkDelete) {
      setConfirmingBulkDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await Promise.all(ids.map((id) => deletePhoto(id)));
      toast(`Deleted ${ids.length} photo${ids.length > 1 ? 's' : ''}`, 'info');
      exitSelection();
    } catch {
      toast('Could not delete photos', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const selectedCountLabel =
    selectedIds.size > 0
      ? `${selectedIds.size} photo${selectedIds.size === 1 ? '' : 's'}`
      : '';

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden select-none">
      {/* Header (iOS / Telegram Navigation Bar) */}
      <header className="shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative flex items-center justify-between px-3 h-12">
          {selecting ? (
            <>
              <button
                type="button"
                onClick={exitSelection}
                className="h-8 px-2 -ml-1 rounded-full text-tg-blue text-sm font-medium flex items-center active:opacity-60 transition-opacity cursor-pointer z-10"
              >
                Cancel
              </button>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="text-[15px] font-bold text-tg-text tabular-nums">
                  {selectedIds.size} Selected
                </span>
              </div>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="h-8 px-2 -mr-1 rounded-full text-tg-blue text-sm font-medium flex items-center active:opacity-60 transition-opacity cursor-pointer z-10"
              >
                {allSelected ? 'Deselect All' : 'Select All'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  if (window.history.length > 1) router.back();
                  else router.push('/tools');
                }}
                aria-label="Back"
                className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all z-10 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
              </button>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="text-[15px] font-bold text-tg-text">Photos</span>
              </div>
              <div className="flex items-center gap-1.5 z-10">
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  aria-label="Import photos"
                  className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/camera')}
                  aria-label="Open camera"
                  className="w-8 h-8 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
        <input
          ref={importInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleImport}
        />
      </header>

      {/* Meta strip */}
      {!selecting && photos.length > 0 && (
        <div className="shrink-0 flex items-center justify-between px-3.5 pt-2.5 pb-1.5">
          <span className="text-[11px] font-medium text-tg-text-hint">
            {photos.length} photo{photos.length === 1 ? '' : 's'} · saved on this device
          </span>
          <button
            type="button"
            onClick={() => {
              setSelecting(true);
              setSelectedIds(new Set());
              setConfirmingBulkDelete(false);
            }}
            aria-label="Select photos"
            className="text-xs font-semibold text-tg-blue leading-none px-1 py-0.5 active:opacity-60 transition-opacity cursor-pointer"
          >
            Select
          </button>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide">
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <RefreshCw className="w-5 h-5 text-tg-text-hint animate-spin" />
          </div>
        ) : photos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center px-8 text-center">
            <div className="w-16 h-16 rounded-full bg-tg-bg-secondary border border-tg-border/30 flex items-center justify-center mb-4">
              <ImageIcon className="w-7 h-7 text-tg-text-hint" />
            </div>
            <p className="text-[15px] font-semibold text-tg-text">No photos yet</p>
            <p className="mt-1.5 max-w-[250px] text-xs leading-relaxed text-tg-text-secondary">
              Photos you shoot in the AI Camera are saved here automatically.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => router.push('/camera')}
                className="h-10 px-5 rounded-full bg-tg-blue text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Open Camera</span>
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="h-10 px-5 rounded-full bg-tg-bg-secondary border border-tg-border/30 text-tg-text text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Import</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            className={`grid grid-cols-3 gap-1.5 px-3.5 pb-5 ${
              selecting ? 'pt-3' : 'pt-1'
            }`}
          >
            {photos.map((photo) => {
              const selected = selectedIds.has(photo.id);
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => {
                    if (selecting) toggleSelected(photo.id);
                    else void openPhoto(photo);
                  }}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-tg-bg-secondary active:opacity-80 transition-all cursor-pointer"
                  aria-label={
                    selecting
                      ? `${selected ? 'Deselect' : 'Select'} photo ${photo.filmName}`
                      : `Photo ${photo.filmName}`
                  }
                  aria-pressed={selecting ? selected : undefined}
                >
                  {photo.thumb ? (
                    <img
                      src={photo.thumb}
                      alt={photo.filmName}
                      className={`w-full h-full object-cover block transition-opacity ${
                        selecting && selected ? 'opacity-60' : ''
                      }`}
                      loading="lazy"
                    />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center text-tg-text-hint">
                      <ImageIcon className="w-6 h-6" />
                    </span>
                  )}
                  {selecting && selected && (
                    <span className="absolute inset-0 rounded-2xl border-2 border-tg-blue pointer-events-none" />
                  )}
                  {selecting && (
                    <span
                      className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center transition-colors ${
                        selected
                          ? 'bg-tg-blue border-white text-white'
                          : 'border-white/90 bg-black/25'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" strokeWidth={3.5} />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Multi-select action bar */}
      {selecting && photos.length > 0 && (
        <div className="shrink-0 border-t border-tg-border/15 bg-tg-bg px-3.5 pt-2.5 pb-2.5 z-20">
          {confirmingBulkDelete ? (
            <div className="flex items-center gap-2">
              <span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-tg-text">
                Delete {selectedIds.size} photo{selectedIds.size === 1 ? '' : 's'}?
              </span>
              <button
                type="button"
                onClick={() => setConfirmingBulkDelete(false)}
                disabled={deleting}
                className="h-10 px-4 rounded-full bg-tg-bg-secondary border border-tg-border/30 text-tg-text text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleBulkDelete()}
                disabled={deleting}
                className="h-10 px-4 rounded-full bg-[#FF453A] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
              >
                {deleting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{deleting ? 'Deleting…' : 'Delete'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleBulkDelete()}
              disabled={selectedIds.size === 0}
              className="w-full h-11 rounded-full bg-[#FF453A] text-white text-[13px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-4 h-4" />
              <span>{selectedCountLabel ? `Delete ${selectedCountLabel}` : 'Delete'}</span>
            </button>
          )}
        </div>
      )}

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
              className="w-9 h-9 rounded-full bg-white/10 border border-white/10 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center min-w-0 px-3">
              <p className="text-[13px] font-bold truncate">{viewerMeta.filmName}</p>
              <p className="text-[10px] text-white/50">{formatPhotoDate(viewerMeta.createdAt)}</p>
            </div>
            <div className="w-9 h-9" />
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center px-3 py-2">
            {viewerLoading || !viewerUrl ? (
              <RefreshCw className="w-6 h-6 text-white/50 animate-spin" />
            ) : (
              <img
                src={viewerUrl}
                alt={viewerMeta.filmName}
                className="max-w-full max-h-full object-contain block rounded-md"
              />
            )}
          </div>

          {confirmingDelete ? (
            <div
              className="shrink-0 px-4 pt-3"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 16px), 16px)' }}
            >
              <div className="flex items-center gap-2">
                <span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-white">
                  Delete this photo?
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="h-10 px-4 rounded-full bg-white/10 border border-white/10 text-white text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="h-10 px-4 rounded-full bg-[#FF453A] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              className="shrink-0 px-5 pt-3 flex items-center gap-2.5"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 16px), 16px)' }}
            >
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="flex-1 h-11 rounded-full bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Save</span>
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="flex-1 h-11 rounded-full bg-[#0088cc] text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4 fill-current -ml-0.5" />
                <span>Send</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                aria-label="Delete photo"
                className="flex-1 h-11 rounded-full bg-[#FF453A]/15 border border-[#FF453A]/30 text-[#FF453A] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </div>
          )}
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
