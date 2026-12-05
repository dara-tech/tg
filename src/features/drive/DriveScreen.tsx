'use client';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronDown,
  Cloud,
  HardDrive,
  Upload,
  Plus,
  Search,
  X,
  FileText,
  FileArchive,
  FileAudio,
  FileVideo,
  FileImage,
  FileSpreadsheet,
  File as FileGeneric,
  LayoutGrid,
  List as ListIcon,
  Trash2,
  Download,
  Share2,
  FolderPlus,
  Check,
  RefreshCw,
  ExternalLink,
  Layers,
  Sparkles,
} from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { toast } from '@/components/ui/Toast';
import clsx from 'clsx';
import type { StorageDrive, DriveFile, FileCategory } from './types';
import {
  getConnectedDrives,
  saveConnectedDrives,
  getActiveDriveId,
  setActiveDriveId,
  fetchDriveFiles,
  uploadFileToDrive,
  deleteFileFromDrive,
  calculateDriveStats,
  getAvailableTelegramChannels,
  formatBytes,
} from './drive.service';

export default function DriveScreen() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Storage drives & active drive
  const [drives, setDrives] = useState<StorageDrive[]>(getConnectedDrives);
  const [activeDriveId, setActiveDriveIdState] = useState<string | null>(getActiveDriveId);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatus, setUploadStatus] = useState<{ current: number; total: number; fileName: string } | null>(null);

  // Filters & display modes
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<FileCategory>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modals
  const [driveSheetOpen, setDriveSheetOpen] = useState<boolean>(false);
  const [addChannelOpen, setAddChannelOpen] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);

  // New channel form state
  const [customChannelName, setCustomChannelName] = useState('');
  const [customChannelId, setCustomChannelId] = useState('');

  // Active drive object (NO MOCKUPS: null if user hasn't added any channel)
  const activeDrive = useMemo(() => {
    if (drives.length === 0) return null;
    return drives.find((d) => d.id === activeDriveId) || drives[0];
  }, [drives, activeDriveId]);

  // Load files for current active drive
  const loadFiles = useCallback(async (drive: StorageDrive) => {
    setLoading(true);
    try {
      const res = await fetchDriveFiles(drive);
      setFiles(res);
    } catch (err) {
      console.error('Failed to load drive files:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeDrive) {
      loadFiles(activeDrive);
    }
  }, [activeDrive, loadFiles]);

  const stats = useMemo(() => calculateDriveStats(files), [files]);

  // Filtered files
  const filteredFiles = useMemo(() => {
    let list = files;
    if (activeCategory !== 'all') {
      list = list.filter((f) => f.category === activeCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.extension.toLowerCase().includes(q) ||
          (f.caption && f.caption.toLowerCase().includes(q))
      );
    }
    return list;
  }, [files, activeCategory, searchQuery]);

  // Handle file uploads
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0 || !activeDrive) return;

    const total = uploadedFiles.length;
    setUploading(true);
    setUploadProgress(2);
    setUploadStatus({ current: 1, total, fileName: uploadedFiles[0].name });

    let succeeded = 0;
    let failed = 0;

    try {
      for (let i = 0; i < total; i++) {
        const file = uploadedFiles[i];
        setUploadStatus({ current: i + 1, total, fileName: file.name });
        try {
          await uploadFileToDrive(activeDrive, file, '', (pct) => {
            const overall = Math.min(99, Math.round(((i + pct / 100) / total) * 100));
            setUploadProgress(Math.max(2, overall));
          });
          succeeded++;
        } catch {
          failed++;
        }
      }
      setUploadProgress(100);
      if (succeeded > 0) {
        toast(
          failed > 0
            ? `Uploaded ${succeeded}/${total} file(s) (${failed} failed)`
            : `Uploaded ${succeeded} file(s) to ${activeDrive.name} ☁️`,
          failed > 0 ? 'info' : 'success'
        );
        await loadFiles(activeDrive);
      } else {
        toast('Upload failed. Please check network connection.', 'error');
      }
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadStatus(null);
      e.target.value = '';
    }
  };

  // Add new channel as storage drive
  const handleConnectChannel = (channel: { id: string; title: string; accessHash?: string }) => {
    const newDrive: StorageDrive = {
      id: channel.id,
      accessHash: channel.accessHash,
      name: channel.title,
      description: `Channel Storage Drive · ID: ${channel.id}`,
      isCustomChannel: true,
      avatarColor: 'bg-tg-blue',
      avatarLetters: channel.title.slice(0, 2).toUpperCase(),
      createdAt: Date.now(),
    };

    const updated = [...drives, newDrive];
    setDrives(updated);
    saveConnectedDrives(updated);
    setActiveDriveIdState(newDrive.id);
    setActiveDriveId(newDrive.id);
    setAddChannelOpen(false);
    setDriveSheetOpen(false);
    toast(`Connected "${channel.title}" as Storage Drive!`, 'success');
  };

  const handleCreateCustomDrive = () => {
    if (!customChannelName.trim()) {
      toast('Please enter a drive or channel name', 'info');
      return;
    }

    const driveId = customChannelId.trim() || `drive-${Date.now().toString().slice(-6)}`;
    const newDrive: StorageDrive = {
      id: driveId,
      name: customChannelName.trim(),
      description: customChannelId ? `Linked to Channel ${customChannelId}` : 'Cloud Storage Drive',
      isCustomChannel: Boolean(customChannelId.trim()),
      avatarColor: 'bg-emerald-600',
      avatarLetters: customChannelName.slice(0, 2).toUpperCase(),
      createdAt: Date.now(),
    };

    const updated = [...drives, newDrive];
    setDrives(updated);
    saveConnectedDrives(updated);
    setActiveDriveIdState(newDrive.id);
    setActiveDriveId(newDrive.id);
    setCustomChannelName('');
    setCustomChannelId('');
    setAddChannelOpen(false);
    setDriveSheetOpen(false);
    toast(`Created Drive "${newDrive.name}"!`, 'success');
  };

  const handleDeleteFile = async (file: DriveFile) => {
    if (!activeDrive) return;
    try {
      await deleteFileFromDrive(activeDrive, file);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      setSelectedFile(null);
      toast('File removed from drive', 'info');
    } catch {
      toast('Failed to delete file', 'error');
    }
  };

  const getFileIcon = (category: DriveFile['category'], ext: string) => {
    const extLower = ext.toLowerCase();
    if (extLower === 'pdf') return <FileText className="w-8 h-8 text-rose-500" />;
    if (['xls', 'xlsx', 'csv'].includes(extLower)) return <FileSpreadsheet className="w-8 h-8 text-emerald-500" />;
    if (['doc', 'docx', 'txt', 'md'].includes(extLower)) return <FileText className="w-8 h-8 text-blue-500" />;
    if (category === 'media') return <FileImage className="w-8 h-8 text-sky-400" />;
    if (category === 'audio') return <FileAudio className="w-8 h-8 text-amber-500" />;
    if (category === 'archives') return <FileArchive className="w-8 h-8 text-purple-500" />;
    return <FileGeneric className="w-8 h-8 text-tg-text-hint" />;
  };

  const availableTelegramChannels = useMemo(() => getAvailableTelegramChannels(), []);

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg overflow-hidden select-none">
      {/* ── Top Header (Apple / Telegram Style iOS Navigation Bar) ── */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative flex items-center justify-between px-3 h-12">
          {/* Left: Back to Tools button */}
          <button
            onClick={() => router.push('/tools')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10 cursor-pointer"
            title="Back to Tools"
            aria-label="Back to Tools"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          {/* Center: Drive Switcher Trigger Button */}
          <button
            onClick={() => setDriveSheetOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-tg-surface border border-tg-border/40 hover:bg-tg-bg-secondary active:scale-98 transition-all max-w-[220px] shadow-xs cursor-pointer"
            title="Switch Storage Drive / Channel"
          >
            <img src="/icons/cloud-drive.png" alt="Cloud Drive" className="w-4 h-4 object-contain rounded-md shrink-0" />
            <span className="text-xs font-bold text-tg-text truncate">
              {activeDrive?.name || 'Cloud Drive'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
          </button>

          {/* Right: View Mode Toggle & Connect Channel */}
          <div className="flex items-center gap-1.5 z-10">
            {activeDrive && (
              <button
                onClick={() => setViewMode((p) => (p === 'grid' ? 'list' : 'grid'))}
                className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
                title={viewMode === 'grid' ? 'Switch to List View' : 'Switch to Grid View'}
              >
                {viewMode === 'grid' ? <ListIcon className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
              </button>
            )}

            <button
              onClick={() => setAddChannelOpen(true)}
              className="w-8 h-8 rounded-full bg-tg-blue hover:bg-tg-blue-dark text-white flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
              title="Add Storage Channel"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Scrollable Body ── */}
      {!activeDrive ? (
        /* Empty State: Zero Channels Connected (ZERO MOCKUPS) */
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center space-y-4">
          <div className="w-24 h-24 flex items-center justify-center mx-auto">
            <img src="/icons/cloud-drive.png" alt="Cloud Drive" className="w-full h-full object-contain drop-shadow-md" />
          </div>

          <div className="space-y-1.5 max-w-xs">
            <h2 className="text-base font-bold text-tg-text">No Storage Channel Connected</h2>
            <p className="text-xs text-tg-text-hint leading-relaxed">
              Connect any private Telegram channel to use as your unlimited storage volume. Files uploaded will be stored permanently on Telegram.
            </p>
          </div>

          <button
            onClick={() => setAddChannelOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-tg-blue hover:bg-tg-blue-dark text-white text-xs font-bold shadow-md active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Connect Telegram Channel</span>
          </button>
        </div>
      ) : (
        <div
          className={clsx(
            'flex-1 min-h-0 overflow-y-auto scrollbar-hide px-3.5 pt-3 space-y-3.5 w-full flex flex-col',
            filteredFiles.length === 0 ? 'pb-3.5' : 'pb-24'
          )}
        >
          {/* Drive Storage Capacity Banner */}
          <div className="shrink-0 bg-gradient-to-br from-amber-500/10 via-tg-surface to-tg-surface rounded-3xl p-4 border border-amber-500/20 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 flex items-center justify-center shrink-0">
                  <img src="/icons/cloud-drive.png" alt="Drive" className="w-full h-full object-contain drop-shadow-xs" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold text-tg-text">{activeDrive.name}</h2>
                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                      UNLIMITED
                    </span>
                  </div>
                  <p className="text-[11px] text-tg-text-hint">
                    {activeDrive.isCustomChannel ? 'Telegram Private Channel Storage' : 'Cloud Storage Volume'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-tg-blue hover:bg-tg-blue-dark disabled:opacity-60 text-white text-xs font-bold active:scale-95 transition-all shadow-xs cursor-pointer"
              >
                {uploading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploading ? `${uploadProgress}%` : 'Upload'}</span>
              </button>
            </div>

            {uploading && (
              <div className="space-y-1.5 pt-1 animate-fade-in">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-tg-text font-medium truncate max-w-[200px]">
                    {uploadStatus
                      ? `Uploading (${uploadStatus.current}/${uploadStatus.total}): ${uploadStatus.fileName}`
                      : 'Uploading...'}
                  </span>
                  <span className="text-tg-blue font-bold font-mono">{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-tg-border/40 overflow-hidden">
                  <div
                    className="h-full bg-tg-blue rounded-full transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-tg-border/20 text-center">
              <div className="bg-tg-bg-secondary/60 rounded-xl p-2 border border-tg-border/10">
                <span className="text-[10px] text-tg-text-hint block font-medium">Total Stored</span>
                <span className="text-xs font-bold text-tg-text font-mono">{stats.totalBytesFormatted}</span>
              </div>
              <div className="bg-tg-bg-secondary/60 rounded-xl p-2 border border-tg-border/10">
                <span className="text-[10px] text-tg-text-hint block font-medium">Files</span>
                <span className="text-xs font-bold text-tg-text font-mono">{stats.totalFiles}</span>
              </div>
              <div className="bg-tg-bg-secondary/60 rounded-xl p-2 border border-tg-border/10">
                <span className="text-[10px] text-tg-text-hint block font-medium">Max Limit</span>
                <span className="text-xs font-bold text-emerald-500 font-mono">∞ Unlimited</span>
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="shrink-0 relative">
            <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files by name or format..."
              className="w-full bg-tg-surface border border-tg-border/30 rounded-xl pl-9 pr-8 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: 'all', label: `All (${stats.totalFiles})` },
              { id: 'documents', label: `Docs (${stats.documentsCount})` },
              { id: 'media', label: `Media (${stats.mediaCount})` },
              { id: 'audio', label: `Audio (${stats.audioCount})` },
              { id: 'archives', label: `Archives (${stats.archivesCount})` },
            ].map((cat) => {
              const isSel = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id as FileCategory)}
                  className={clsx(
                    'px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-95 cursor-pointer',
                    isSel
                      ? 'bg-tg-text text-tg-bg font-bold shadow-xs'
                      : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text border border-tg-border/30'
                  )}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* File Explorer Content */}
          {loading ? (
            <div className="py-16 text-center space-y-3">
              <RefreshCw className="w-7 h-7 text-tg-blue animate-spin mx-auto opacity-80" />
              <p className="text-xs text-tg-text-hint">Fetching files from Telegram Cloud Storage...</p>
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="flex-1 min-h-[460px] max-sm:min-h-[calc(100dvh-380px)] flex flex-col items-center justify-center text-center space-y-4 bg-tg-surface/40 rounded-3xl border border-tg-border/20 p-6">
              <div className="w-20 h-20 flex items-center justify-center mx-auto">
                <img src="/icons/cloud-drive.png" alt="Cloud Drive" className="w-full h-full object-contain drop-shadow-sm" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <h3 className="text-sm font-bold text-tg-text">No Files Stored Yet</h3>
                <p className="text-xs text-tg-text-hint leading-relaxed">
                  {searchQuery
                    ? 'No matching files found. Clear search or try another keyword.'
                    : 'This storage channel is empty. Upload documents, photos, audio, or archives to store them permanently.'}
                </p>
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold shadow-xs active:scale-95 transition-all inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload to Channel</span>
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* Grid View */
            <div className="grid grid-cols-2 gap-2.5">
              {filteredFiles.map((file) => (
                <div
                  key={file.id}
                  onClick={() => setSelectedFile(file)}
                  className="bg-tg-surface rounded-2xl p-3 border border-tg-border/30 hover:border-tg-blue/40 active:scale-98 transition-all flex flex-col justify-between group cursor-pointer shadow-2xs"
                >
                  <div className="flex items-start justify-between">
                    <div className="p-2 rounded-xl bg-tg-bg-secondary flex items-center justify-center shadow-2xs">
                      {getFileIcon(file.category, file.extension)}
                    </div>
                    <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase font-mono bg-tg-bg-secondary text-tg-text-hint border border-tg-border/20">
                      {file.extension}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1">
                    <h4 className="text-xs font-bold text-tg-text truncate group-hover:text-tg-blue transition-colors">
                      {file.name}
                    </h4>
                    <div className="flex items-center justify-between text-[10px] text-tg-text-hint font-mono">
                      <span>{file.sizeFormatted}</span>
                      <span>{file.uploadedDateFormatted.split('·')[0]}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* List View */
            <div className="bg-tg-surface rounded-2xl border border-tg-border/30 divide-y divide-tg-border/15 overflow-hidden">
              {filteredFiles.map((file) => (
                <div
                  key={file.id}
                  onClick={() => setSelectedFile(file)}
                  className="p-3 flex items-center justify-between hover:bg-tg-bg-secondary/40 active:bg-tg-bg-secondary transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <div className="w-10 h-10 rounded-xl bg-tg-bg-secondary flex items-center justify-center shrink-0">
                      {getFileIcon(file.category, file.extension)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-tg-text truncate">{file.name}</h4>
                      <p className="text-[10px] text-tg-text-hint font-mono">
                        {file.sizeFormatted} · {file.uploadedDateFormatted}
                      </p>
                    </div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase font-mono bg-tg-bg-secondary text-tg-text-hint shrink-0">
                    {file.extension}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Hidden File Input for Native File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* ── Storage Drive / Channel Selector BottomSheet ── */}
      <BottomSheet
        open={driveSheetOpen}
        onClose={() => setDriveSheetOpen(false)}
        title="Select Storage Channel"
      >
        <div className="p-4 space-y-3.5">
          <p className="text-xs text-tg-text-secondary leading-relaxed">
            Each channel acts as an independent cloud drive with <strong>unlimited storage</strong>. Tap any channel drive to switch, or add a new channel.
          </p>

          <div className="space-y-2">
            {drives.map((d) => {
              const isSel = d.id === activeDriveId;
              return (
                <div
                  key={d.id}
                  onClick={() => {
                    setActiveDriveIdState(d.id);
                    setActiveDriveId(d.id);
                    setDriveSheetOpen(false);
                    toast(`Switched to "${d.name}"`, 'info');
                  }}
                  className={clsx(
                    'p-3 rounded-2xl border transition-all flex items-center justify-between cursor-pointer active:scale-98',
                    isSel
                      ? 'bg-tg-blue/10 border-tg-blue text-tg-blue shadow-xs'
                      : 'bg-tg-bg-secondary border-tg-border/30 hover:border-tg-border text-tg-text'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-tg-surface flex items-center justify-center border border-tg-border/20 shadow-2xs font-bold text-xs text-tg-text">
                      {d.avatarLetters || 'CH'}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-tg-text">{d.name}</h4>
                      <p className="text-[10px] text-tg-text-hint">{d.description || 'Channel Bucket'}</p>
                    </div>
                  </div>

                  {isSel && <Check className="w-4 h-4 text-tg-blue" />}
                </div>
              );
            })}
          </div>

          <button
            onClick={() => {
              setDriveSheetOpen(false);
              setAddChannelOpen(true);
            }}
            className="w-full py-2.5 rounded-xl border border-dashed border-tg-border/50 text-tg-blue hover:bg-tg-blue/5 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-98 transition-all cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Connect Another Telegram Channel</span>
          </button>
        </div>
      </BottomSheet>

      {/* ── Connect Telegram Channel BottomSheet ── */}
      <BottomSheet
        open={addChannelOpen}
        onClose={() => setAddChannelOpen(false)}
        title="Add Storage Channel"
      >
        <div className="p-4 space-y-4">
          <p className="text-xs text-tg-text-secondary leading-relaxed">
            Link any private Telegram channel to use as a dedicated cloud storage volume. All files uploaded will be stored permanently on Telegram servers.
          </p>

          {/* Quick pick from user's channels */}
          {availableTelegramChannels.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-tg-text-hint">
                Your Available Channels
              </label>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {availableTelegramChannels.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => handleConnectChannel(c)}
                    className="w-full p-2.5 rounded-xl bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-left flex items-center justify-between active:scale-98 transition-all cursor-pointer"
                  >
                    <span className="text-xs font-bold text-tg-text truncate">{c.title}</span>
                    <span className="text-[10px] text-tg-blue font-bold shrink-0">Connect</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom channel input */}
          <div className="space-y-3 pt-2 border-t border-tg-border/20">
            <label className="text-xs font-bold uppercase tracking-wider text-tg-text-hint">
              Or Custom Channel Bucket
            </label>
            <input
              type="text"
              value={customChannelName}
              onChange={(e) => setCustomChannelName(e.target.value)}
              placeholder="e.g. Media Drive, Contracts Vault"
              className="w-full bg-tg-surface border border-tg-border/30 rounded-xl px-3 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
            />
            <input
              type="text"
              value={customChannelId}
              onChange={(e) => setCustomChannelId(e.target.value)}
              placeholder="Channel Peer ID (optional, e.g. -100123456789)"
              className="w-full bg-tg-surface border border-tg-border/30 rounded-xl px-3 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue font-mono text-[11px]"
            />

            <button
              onClick={handleCreateCustomDrive}
              className="w-full py-2.5 rounded-xl bg-tg-blue hover:bg-tg-blue-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add as Storage Volume</span>
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* ── File Details & Actions BottomSheet ── */}
      <BottomSheet
        open={Boolean(selectedFile)}
        onClose={() => setSelectedFile(null)}
        title="File Details"
      >
        {selectedFile && (
          <div className="p-4 space-y-4">
            {/* Header: Icon + Name */}
            <div className="flex flex-col items-center justify-center text-center py-2 space-y-2">
              <div className="w-16 h-16 rounded-2xl bg-tg-bg-secondary p-3 flex items-center justify-center shadow-xs border border-tg-border/20">
                {getFileIcon(selectedFile.category, selectedFile.extension)}
              </div>
              <div>
                <h3 className="text-sm font-bold text-tg-text break-all max-w-xs mx-auto">
                  {selectedFile.name}
                </h3>
                <p className="text-xs font-mono text-tg-blue mt-0.5">
                  {selectedFile.sizeFormatted} · {selectedFile.extension.toUpperCase()}
                </p>
              </div>
            </div>

            {/* Meta Table */}
            <div className="bg-tg-bg-secondary rounded-2xl border border-tg-border/25 divide-y divide-tg-border/15 overflow-hidden text-xs">
              <div className="flex items-center justify-between p-3">
                <span className="text-tg-text-hint font-medium">Storage Drive</span>
                <span className="font-bold text-tg-text">{activeDrive?.name}</span>
              </div>
              <div className="flex items-center justify-between p-3">
                <span className="text-tg-text-hint font-medium">Uploaded</span>
                <span className="font-bold text-tg-text font-mono">{selectedFile.uploadedDateFormatted}</span>
              </div>
              <div className="flex items-center justify-between p-3">
                <span className="text-tg-text-hint font-medium">MIME Type</span>
                <span className="font-mono text-[11px] text-tg-text font-bold truncate max-w-[180px]">
                  {selectedFile.mimeType}
                </span>
              </div>
              <div className="flex items-center justify-between p-3">
                <span className="text-tg-text-hint font-medium">Retention</span>
                <span className="font-bold text-emerald-500">Permanent (Telegram Cloud)</span>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const { call: mtprotoCall } = await import('@/core/telegram/mtproto.client');
                    const msgId = Number((selectedFile as { messageId?: number }).messageId || selectedFile.id);
                    if (activeDrive?.channelId && activeDrive?.accessHash && Number.isFinite(msgId)) {
                      await mtprotoCall('messages.forwardMessages', {
                        from_peer: {
                          _: 'inputPeerChannel',
                          channel_id: Number(activeDrive.channelId),
                          access_hash: activeDrive.accessHash,
                        },
                        id: [msgId],
                        random_id: [Math.floor(Math.random() * 1e15)],
                        to_peer: { _: 'inputPeerSelf' },
                      });
                    } else {
                      await mtprotoCall('messages.sendMessage', {
                        peer: { _: 'inputPeerSelf' },
                        message: `📁 ${selectedFile.name}`,
                        random_id: Math.floor(Math.random() * 1e15),
                      });
                    }
                    toast(`Sent "${selectedFile.name}" to Saved Messages`, 'success');
                    setSelectedFile(null);
                  } catch {
                    toast(`Failed to share "${selectedFile.name}"`, 'error');
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-tg-blue hover:bg-tg-blue-dark text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-98 transition-all cursor-pointer shadow-xs"
              >
                <Share2 className="w-4 h-4" />
                <span>Share to Telegram Chat</span>
              </button>

              <button
                type="button"
                onClick={() => handleDeleteFile(selectedFile)}
                className="w-full py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-98 transition-all cursor-pointer border border-rose-500/20"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete from Channel</span>
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
