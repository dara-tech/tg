'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, FileText, Loader2, RefreshCw, Search, X } from 'lucide-react';
import {
  downloadMediaUrl,
  fetchRealDialogs,
  fetchSharedMedia,
  isMTProtoConfigured,
  type MediaAttachment,
} from '@/services/telegram.real';
import { toast } from '@/components/ui/Toast';

const BOOK_EXTENSIONS = ['pdf', 'txt', 'md', 'markdown'];

interface ChatOption {
  id: string;
  title: string;
  accessHash: string;
  letters: string;
  color: string;
  avatarUrl?: string;
  saved?: boolean;
}

interface BookFile {
  messageId: number;
  name: string;
  size?: number;
  date: number;
  media: MediaAttachment;
}

function getExtension(name?: string, mimeType?: string): string {
  const fromName = (name || '').split('/').pop()?.split('.').pop()?.toLowerCase() || '';
  if (fromName) return fromName;
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType === 'text/markdown') return 'md';
  if (mimeType === 'text/plain') return 'txt';
  return '';
}

function isBookFile(media: MediaAttachment): boolean {
  if (media.kind !== 'document') return false;
  const ext = getExtension(media.fileName, media.mimeType);
  if (BOOK_EXTENSIONS.includes(ext)) return true;
  const mime = media.mimeType || '';
  return mime === 'application/pdf' || mime === 'text/plain' || mime === 'text/markdown';
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(seconds: number): string {
  try {
    return new Date(seconds * 1000).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function TelegramBookImport({
  open,
  onClose,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (file: File) => Promise<boolean>;
}) {
  const [step, setStep] = useState<'chats' | 'files'>('chats');
  const [chatSearch, setChatSearch] = useState('');
  const [chats, setChats] = useState<ChatOption[]>([]);
  const [chat, setChat] = useState<ChatOption | null>(null);
  const [files, setFiles] = useState<BookFile[]>([]);
  const [busy, setBusy] = useState<'chats' | 'files' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<number | null>(null);

  const loadChats = async () => {
    setBusy('chats');
    setError(null);
    try {
      const dialogs = await fetchRealDialogs(80);
      const options: ChatOption[] = dialogs.map((d) => ({
        id: d.id,
        title: d.title,
        accessHash: d.accessHash || '0',
        letters: d.avatarLetters,
        color: d.avatarColor,
        avatarUrl: d.avatarUrl,
        saved: Boolean(d.isSavedMessages) || d.id === 'me',
      }));
      const saved = options.find((o) => o.saved);
      const rest = options.filter((o) => !o.saved);
      setChats([
        saved || {
          id: 'me',
          title: 'Saved Messages',
          accessHash: '0',
          letters: 'SM',
          color: '#3b82f6',
          saved: true,
        },
        ...rest,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your chats');
    } finally {
      setBusy(null);
    }
  };

  const loadFiles = async (target: ChatOption) => {
    setBusy('files');
    setError(null);
    try {
      const messages = await fetchSharedMedia(target.id, 'files', target.accessHash, 100);
      const list: BookFile[] = [];
      for (const m of messages) {
        const media = m.media;
        if (!media || !isBookFile(media)) continue;
        media.messageId = m.id;
        media.chatId = target.id;
        list.push({
          messageId: m.id,
          name: (media.fileName || `telegram-${m.id}`).split('/').pop() || `telegram-${m.id}`,
          size: media.size,
          date: m.date,
          media,
        });
      }
      setFiles(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load files from this chat');
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (!open) return;
    setStep('chats');
    setChat(null);
    setChats([]);
    setFiles([]);
    setChatSearch('');
    setImportingId(null);
    setError(null);
    if (isMTProtoConfigured()) {
      void loadChats();
    }
  }, [open]);

  const visibleChats = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => c.title.toLowerCase().includes(q));
  }, [chats, chatSearch]);

  if (!open) return null;

  const openChat = (option: ChatOption) => {
    setChat(option);
    setStep('files');
    setFiles([]);
    void loadFiles(option);
  };

  const handleImport = async (file: BookFile) => {
    if (importingId !== null) return;
    setImportingId(file.messageId);
    try {
      const url = await downloadMediaUrl(file.media);
      if (!url) throw new Error('Telegram did not return this file. Try again.');
      const blob = await (await fetch(url)).blob();
      const uploaded = new File([blob], file.name, {
        type: file.media.mimeType || blob.type || 'application/octet-stream',
      });
      const ok = await onImport(uploaded);
      if (ok) onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import failed', 'error');
    } finally {
      setImportingId(null);
    }
  };

  const connected = isMTProtoConfigured();

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-tg-border/20 bg-tg-surface">
        <div className="flex shrink-0 items-center gap-2 border-b border-tg-border/15 px-3 py-2.5">
          {step === 'files' ? (
            <button
              type="button"
              onClick={() => {
                setStep('chats');
                setChat(null);
                setFiles([]);
                setError(null);
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tg-bg text-tg-text"
              aria-label="Back to chats"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-tg-text">Import from Telegram</p>
            <p className="truncate text-[11px] text-tg-text-hint">
              {step === 'chats' ? 'Choose a chat' : chat?.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tg-bg text-tg-text-hint"
            aria-label="Close import sheet"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!connected ? (
          <div className="space-y-2 px-5 py-10 text-center">
            <p className="text-sm font-semibold text-tg-text">Telegram is not connected</p>
            <p className="text-xs text-tg-text-hint">
              Sign in to Telegram first, then import book files from any chat.
            </p>
          </div>
        ) : step === 'chats' ? (
          <>
            <div className="shrink-0 px-3 pt-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tg-text-hint" />
                <input
                  type="text"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full rounded-xl border border-tg-border/25 bg-tg-bg py-2 pl-8 pr-3 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none"
                />
              </div>
            </div>
            <div className="min-h-[12rem] flex-1 overflow-y-auto p-2">
              {busy === 'chats' ? (
                <div className="flex h-40 items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-tg-blue" />
                </div>
              ) : error ? (
                <div className="space-y-3 px-3 py-8 text-center">
                  <p className="text-xs text-tg-text-secondary">{error}</p>
                  <p className="text-[11px] text-tg-text-hint">
                    Make sure you are signed in to Telegram, then try again.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadChats()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-tg-blue px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              ) : visibleChats.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-tg-text-hint">No chats match your search.</p>
              ) : (
                visibleChats.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => openChat(option)}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-tg-bg"
                  >
                    {option.avatarUrl ? (
                      <img src={option.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                        style={{ backgroundColor: option.color }}
                      >
                        {option.letters}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-tg-text">
                      {option.saved ? 'Saved Messages' : option.title}
                    </span>
                  </button>
                ))
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex shrink-0 items-center justify-between px-3 pt-3">
              <span className="text-[11px] text-tg-text-hint">
                {busy === 'files' ? 'Loading documents...' : `${files.length} book file${files.length === 1 ? '' : 's'}`}
              </span>
              <button
                type="button"
                disabled={busy === 'files'}
                onClick={() => chat && void loadFiles(chat)}
                className="flex items-center gap-1 rounded-lg bg-tg-bg px-2 py-1 text-[11px] font-medium text-tg-text-hint disabled:opacity-50"
                aria-label="Reload files"
              >
                <RefreshCw className={`h-3 w-3 ${busy === 'files' ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            <div className="min-h-[12rem] flex-1 overflow-y-auto p-2">
              {busy === 'files' ? (
                <div className="flex h-40 items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-tg-blue" />
                </div>
              ) : error ? (
                <div className="space-y-3 px-3 py-8 text-center">
                  <p className="text-xs text-tg-text-secondary">{error}</p>
                  <button
                    type="button"
                    onClick={() => chat && void loadFiles(chat)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-tg-blue px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              ) : files.length === 0 ? (
                <div className="space-y-2 px-4 py-10 text-center">
                  <FileText className="mx-auto h-7 w-7 text-tg-text-hint" />
                  <p className="text-xs font-medium text-tg-text">No book files in this chat yet</p>
                  <p className="text-[11px] text-tg-text-hint">
                    Send a PDF, TXT, or MD file to this chat, then tap Refresh.
                  </p>
                </div>
              ) : (
                files.map((file) => {
                  const ext = getExtension(file.name, file.media.mimeType).toUpperCase() || 'FILE';
                  const importing = importingId === file.messageId;
                  return (
                    <button
                      key={file.messageId}
                      type="button"
                      disabled={importingId !== null}
                      onClick={() => void handleImport(file)}
                      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-tg-bg disabled:opacity-60"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-tg-blue/10 text-[9px] font-bold text-tg-blue">
                        {ext}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-tg-text">{file.name}</span>
                        <span className="block text-[11px] text-tg-text-hint">
                          {[formatSize(file.size), formatDate(file.date)].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      {importing ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-tg-blue" />
                      ) : (
                        <span className="shrink-0 text-[11px] font-medium text-tg-blue">Import</span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
            <p className="shrink-0 border-t border-tg-border/15 px-4 py-2.5 text-[11px] leading-relaxed text-tg-text-hint">
              Files are downloaded from Telegram into My Book. Large PDFs can take a moment.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
