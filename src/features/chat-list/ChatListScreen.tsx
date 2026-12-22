'use client';
import { ChannelsService } from '@/services/channels.service';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';

const forumPreviewCache = new Map<string, string[]>();
import { useState, useEffect, useRef, useCallback, useMemo, memo, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { useInView } from '@/hooks/useInView';
import clsx from 'clsx';
import {
  BarChart2,
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Link2,
  MapPin,
  MessageCircle,
  Mic,
  Pin,
  Play,
  Search,
  Smile,
  SquarePen,
  Star,
  Trash2,
  User as UserIcon,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar }     from '@/components/ui/Avatar';
import { TelegramTicks } from '@/components/ui/TelegramTicks';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button }     from '@/components/ui/Button';
import { Input }      from '@/components/ui/Input';
import { DialogSkeletonList } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { toast }      from '@/components/ui/Toast';
import { StoriesRow } from './StoriesRow';
import { NewChatModal } from './NewChatModal';
import { useAuthStore } from '@/store/auth.store';
import { useDialogsStore, type DialogMediaMeta } from '@/store/dialogs.store';
import { getCachedMessages, setCachedMessages } from '@/core/storage/messages';
import { onMTProtoUpdate } from '@/core/telegram/mtproto.client';
import { createRealChannel, createRealGroup, clearRealHistory, downloadMediaUrl, fetchRealDialogs, fetchRealHistory, fetchRealStories, getMediaPreviewLabel, getMediaUrlSync, isMTProtoConfigured, markDialogUnread, markHistoryRead, parseMedia, toDialogMediaMeta, toggleDialogPin, toggleMuteRealChat, type MediaAttachment, type RawMedia, type RealDialogItem, type RealMessageItem, type RealStoryItem } from '@/services/telegram.real';
import { format, isToday, differenceInCalendarDays } from 'date-fns';

type Tab = 'all' | 'personal' | 'groups' | 'channels' | 'unread';

function formatDialogTime(ts: number) {
  const d = new Date(ts * 1000);
  if (isToday(d)) return format(d, 'HH:mm');
  if (differenceInCalendarDays(new Date(), d) < 7) return format(d, 'EEE');
  return format(d, 'M/d');
}

function PreviewMedia({
  media,
  hasCaption,
  hasHeader = false,
  time,
  isOut,
  status,
}: {
  media: MediaAttachment;
  hasCaption: boolean;
  hasHeader?: boolean;
  time: string;
  isOut: boolean;
  status?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(media.localUrl ?? null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (media.localUrl) {
      setBlobUrl(media.localUrl);
      return;
    }
    if (
      media.kind === 'photo' ||
      (media.kind === 'video' && Boolean(media.thumbSize)) ||
      (media.kind === 'sticker' &&
        (media.mimeType?.startsWith('image/') ||
          media.mimeType?.startsWith('video/') ||
          media.mimeType === 'application/x-tgsticker'))
    ) {
      let cancelled = false;
      setLoading(true);
      downloadMediaUrl(media, media.kind === 'video')
        .then((url) => {
          if (!cancelled) setBlobUrl(url);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [media]);

  if (media.kind === 'photo') {
    const isFullWidth = hasCaption || hasHeader;
    const radiusClass = hasHeader
      ? 'rounded-none'
      : hasCaption
      ? 'rounded-t-2xl'
      : 'rounded-2xl';
    return (
      <div className={`relative overflow-hidden ${isFullWidth ? 'w-full' : ''}`}>
        {blobUrl ? (
          <img
            src={blobUrl}
            alt="Photo"
            className={`block object-cover ${
              isFullWidth
                ? `w-full max-h-[240px] ${radiusClass}`
                : 'max-w-[220px] max-h-[220px] min-w-[140px] rounded-2xl'
            }`}
          />
        ) : (
          <div
            className={`bg-tg-surface flex flex-col items-center justify-center gap-1 text-tg-text-hint ${
              isFullWidth ? `w-full h-[160px] ${radiusClass}` : 'w-[180px] h-[130px]'
            }`}
          >
            <ImageIcon className="w-6 h-6 opacity-60" />
            <span className="text-[11px]">{loading ? 'Loading…' : 'Photo'}</span>
          </div>
        )}
        {!hasCaption && (
          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-white/95 text-[10px] flex items-center gap-1">
            <span>{time}</span>
            {isOut && (
              <TelegramTicks
                variant={status === 'read' ? 'double' : 'single'}
                className="w-3.5 h-2.5 text-sky-200 shrink-0"
              />
            )}
          </span>
        )}
      </div>
    );
  }

  if (media.kind === 'sticker') {
    if (blobUrl) {
      if (media.mimeType?.startsWith('video/')) {
        return <video src={blobUrl} autoPlay loop muted playsInline className="w-24 h-24 object-contain" />;
      }
      return <img src={blobUrl} alt={media.fileName || 'Sticker'} className="w-24 h-24 object-contain" />;
    }
    return <span className="text-4xl block p-2">{media.fileName?.replace('Sticker ', '') || '🧩'}</span>;
  }

  if (media.kind === 'video') {
    const dur = media.duration
      ? `${Math.floor(media.duration / 60)}:${String(Math.floor(media.duration % 60)).padStart(2, '0')}`
      : 'Video';
    if (blobUrl) {
      const isFullWidth = hasCaption || hasHeader;
      const radiusClass = hasHeader
        ? 'rounded-none'
        : hasCaption
        ? 'rounded-t-2xl'
        : 'rounded-xl';
      return (
        <div className={`relative overflow-hidden ${isFullWidth ? `w-full ${radiusClass}` : 'rounded-xl'}`}>
          <img
            src={blobUrl}
            alt="Video"
            className={`block object-cover ${
              isFullWidth ? 'w-full max-h-[220px]' : 'max-w-[220px] max-h-[180px] min-w-[140px]'
            }`}
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/25">
            <div className="w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </div>
          </div>
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px]">
            {dur}
          </span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 text-xs font-medium py-0.5">
        <div className="w-7 h-7 rounded-full bg-black/25 flex items-center justify-center shrink-0">
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
        </div>
        <span>{dur}</span>
      </div>
    );
  }

  if (media.kind === 'voice') {
    const dur = media.duration
      ? `${Math.floor(media.duration / 60)}:${String(Math.floor(media.duration % 60)).padStart(2, '0')}`
      : 'Voice';
    return (
      <div className="flex items-center gap-2 text-xs font-medium py-0.5">
        <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isOut ? 'bg-white/20' : 'bg-tg-blue/15 text-tg-blue'}`}>
          <Mic className="w-3.5 h-3.5" />
        </div>
        <span>Voice · {dur}</span>
      </div>
    );
  }

  if (media.kind === 'webpage') {
    if (!media.webPage?.title && !media.webPage?.siteName) return null;
    return (
      <div className="border-l-2 border-tg-blue pl-2 my-1 text-left">
        {media.webPage.siteName && <p className="text-[11px] font-bold opacity-85">{media.webPage.siteName}</p>}
        {media.webPage.title && <p className="text-xs font-medium line-clamp-2">{media.webPage.title}</p>}
      </div>
    );
  }

  if (media.kind === 'document') {
    const sizeStr = media.size
      ? media.size >= 1024 * 1024
        ? `${(media.size / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`
        : `${(media.size / 1024).toFixed(1).replace(/\.0$/, '')} KB`
      : '';
    const ext = media.fileName?.match(/\.([a-zA-Z0-9]{1,6})$/)?.[1]?.toUpperCase() || 'FILE';
    return (
      <div className="flex items-center gap-2 py-0.5">
        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isOut ? 'bg-white/20 text-white' : 'bg-tg-blue/15 text-tg-blue'}`}>
          <FileText className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium truncate max-w-[180px]">{media.fileName || 'File'}</p>
          <p className="text-[10px] opacity-75">{[sizeStr, ext].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
    );
  }

  return (
    <p className="text-xs opacity-85">
      {media.kind === 'geo'
        ? `📍 ${media.title || 'Location'}`
        : media.kind === 'contact'
        ? `👤 ${media.contactName || 'Contact'}`
        : media.kind === 'poll'
        ? `📊 ${media.pollQuestion || 'Poll'}`
        : `📎 ${media.fileName || 'Attachment'}`}
    </p>
  );
}

export default function ChatListScreen() {
  const router = useRouter();
  const [tab, setTab]     = useState<Tab>('all');
  const [error, setError] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [previewDialog, setPreviewDialog] = useState<RealDialogItem | null>(null);
  const previewOpenedAtRef = useRef(0);
  const openPreview = useCallback((dialog: RealDialogItem) => {
    previewOpenedAtRef.current = Date.now();
    setPreviewDialog(dialog);
  }, []);
  const [chatHighlights, setChatHighlights] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('tg_chat_highlights_v1');
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  const setDialogHighlight = (dialogId: string, color: string | null) => {
    setChatHighlights((prev) => {
      const next = { ...prev };
      if (color) next[dialogId] = color;
      else delete next[dialogId];
      try {
        localStorage.setItem('tg_chat_highlights_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const [chatHighlightBlur, setChatHighlightBlur] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('tg_chat_highlight_blur_v1');
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const setDialogHighlightBlur = (dialogId: string, blur: number) => {
    setChatHighlightBlur((prev) => {
      const next = { ...prev, [dialogId]: blur };
      try {
        localStorage.setItem('tg_chat_highlight_blur_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const [previewMessages, setPreviewMessages] = useState<RealMessageItem[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [storiesExpanded, setStoriesExpanded] = useState(true);
  const [stories, setStories] = useState<RealStoryItem[]>([]);
  const [myStories, setMyStories] = useState<RealStoryItem[]>([]);
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [myProfile, setMyProfile] = useState<{
    id?: number;
    accessHash?: string;
    name: string;
    letters: string;
    color: string;
    hasPhoto?: boolean;
    photoId?: string;
  } | undefined>(undefined);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const myUserId = useAuthStore((s) => s.userId);
  const dialogs = useDialogsStore((s) => s.dialogs);
  const isLoading = useDialogsStore((s) => s.isLoading);
  const isLoadingMore = useDialogsStore((s) => s.isLoadingMore);
  const hasMore = useDialogsStore((s) => s.hasMore);
  const setDialogs = useDialogsStore((s) => s.setDialogs);
  const appendDialogs = useDialogsStore((s) => s.appendDialogs);
  const mergeDialogs = useDialogsStore((s) => s.mergeDialogs);
  const setLoading = useDialogsStore((s) => s.setLoading);
  const setLoadingMore = useDialogsStore((s) => s.setLoadingMore);
  const setHasMore = useDialogsStore((s) => s.setHasMore);
  const updateUnread = useDialogsStore((s) => s.updateUnread);
  const updateLastMessage = useDialogsStore((s) => s.updateLastMessage);
  const [initialized, setInitialized] = useState(() => {
    const s = useDialogsStore.getState();
    return s.dialogs.length > 0 || s.lastFetchedAt > 0;
  });
  // Track whether a fresh fetch is in-flight (separate from isLoading to avoid skeleton flash on stale-while-revalidate)
  const fetchingRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadingMoreRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const prefetchedKeyRef = useRef('');
  useEffect(() => {
    const top = dialogs.slice(0, 6);
    const key = top.map((d) => d.id).join(',');
    if (!key || key === prefetchedKeyRef.current) return;
    prefetchedKeyRef.current = key;
    for (const d of top) router.prefetch(`/chat/${d.id}`);
  }, [dialogs, router]);

  useEffect(() => {
    if (!previewDialog) {
      setPreviewMessages([]);
      setPreviewLoading(false);
      return;
    }
    if (!isMTProtoConfigured()) return;
    let cancelled = false;
    setPreviewLoading(true);
    setPreviewMessages([]);
    fetchRealHistory(
      previewDialog.id,
      previewDialog.accessHash || '0',
      25,
      previewDialog.readOutboxMaxId ?? 0
    )
      .then((msgs) => {
        if (cancelled) return;
        setPreviewMessages(msgs);
        requestAnimationFrame(() => {
          if (previewScrollRef.current) {
            previewScrollRef.current.scrollTop = previewScrollRef.current.scrollHeight;
          }
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => { cancelled = true; };
  }, [previewDialog]);

  useEffect(() => {
    try {
      const cached = localStorage.getItem('tg-my-profile');
      if (cached) {
        const p = JSON.parse(cached) as {
          id?: number;
          accessHash?: string;
          name?: string;
          color?: string;
          hasPhoto?: boolean;
          photoId?: string;
        };
        if (p.name) {
          setMyProfile({
            id: p.id,
            accessHash: p.accessHash,
            name: p.name,
            letters: p.name.slice(0, 2).toUpperCase(),
            color: p.color || '#2563EB',
            hasPhoto: p.hasPhoto,
            photoId: p.photoId,
          });
        }
      }
    } catch {}
    if (!isMTProtoConfigured()) return;
    fetchRealStories().then(setStories).catch(() => {});
  }, []);

  useEffect(() => {
    if (storiesExpanded && stories.length === 0 && isMTProtoConfigured()) {
      fetchRealStories().then(setStories).catch(() => {});
    }
  }, [storiesExpanded, stories.length]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('tg-my-stories');
      if (saved) {
        const parsed = JSON.parse(saved) as RealStoryItem[];
        const cutoff = Math.floor(Date.now() / 1000) - 86400;
        setMyStories(parsed.filter((s) => s.date > cutoff));
      }
    } catch {}
  }, []);

  const loadDialogs = useCallback((force = false) => {
    if (!useAuthStore.getState().isAuthorized) {
      setLoading(false);
      setInitialized(true);
      return;
    }
    if (!isMTProtoConfigured()) {
      setError('Configure NEXT_PUBLIC_API_ID and NEXT_PUBLIC_API_HASH in .env.local to connect to Telegram.');
      setDialogs([]);
      setInitialized(true);
      return;
    }
    // Debounce: skip if already in-flight
    if (fetchingRef.current && !force) return;
    fetchingRef.current = true;

    // Show spinner only when we have no cached data to display
    if (useDialogsStore.getState().dialogs.length === 0) setLoading(true);
    setError('');

    fetchRealDialogs(40, 0)
      .then((real) => {
        if (useDialogsStore.getState().dialogs.length === 0) {
          setDialogs(real, real.length >= 40);
        } else {
          // Merge so paginated-in dialogs and local extras survive the 30 s refresh
          mergeDialogs(real);
        }
      })
      .catch((e: unknown) => {
        const errObj = e as { error_message?: string; message?: string; type?: string };
        const rawMsg = e instanceof Error
          ? e.message
          : errObj?.error_message || errObj?.message || (errObj?.type ? `Connection error (${errObj.type})` : 'Sign in required to load chats.');
        console.warn('[Dialogs] fetchRealDialogs:', rawMsg, e);
        if (errObj?.error_message === 'SESSION_PASSWORD_NEEDED') {
          router.replace('/auth?step=password');
          return;
        }
        if (rawMsg.startsWith('FLOOD_WAIT_')) {
          const secs = rawMsg.replace('FLOOD_WAIT_', '');
          setError(`Rate limited by Telegram. Please wait ${secs}s and tap Retry.`);
          return;
        }
        // Don't show error if we already have cached dialogs
        if (useDialogsStore.getState().dialogs.length === 0) setError(rawMsg);
      })
      .finally(() => {
        fetchingRef.current = false;
        setLoading(false);
        setInitialized(true);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scheduleDialogsRefresh = useCallback((delay = 350) => {
    if (refreshTimerRef.current) return;
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      loadDialogs(false);
    }, delay);
  }, [loadDialogs]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMore || dialogs.length === 0 || !isMTProtoConfigured()) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const last = dialogs[dialogs.length - 1];
      const more = await fetchRealDialogs(
        40,
        last.lastMessageDate,
        last.topMessageId || 0,
        last.id,
        last.accessHash || '0'
      );

      if (!more || more.length === 0) {
        setHasMore(false);
      } else {
        appendDialogs(more, more.length >= 40);
      }
    } catch (e) {
      console.warn('[Dialogs] handleLoadMore error:', e);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, dialogs, appendDialogs, setLoadingMore, setHasMore]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '350px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [handleLoadMore]);

  useEffect(() => {
    // Initial load
    loadDialogs(false);

    // Re-fetch when app comes back to foreground (coalesced — visibilitychange and focus fire together)
    const onVisible = () => {
      if (document.visibilityState === 'visible') scheduleDialogsRefresh(150);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);

    // Live updates via MTProto
    let unsub: (() => void) | undefined;
    if (isMTProtoConfigured()) {
      try {
        unsub = onMTProtoUpdate((ev) => {
          const updates = ev.updates ?? (ev.update ? [ev.update] : []);
          let shouldRefresh = false;
          for (const u of updates as Array<{
            _: string;
            max_id?: number;
            message?: {
              id: number;
              message?: string;
              date: number;
              out?: boolean;
              media?: RawMedia;
              action?: { _: string };
              peer_id?: { user_id?: string | number; chat_id?: string | number; channel_id?: string | number };
            };
          }>) {
            if ((u._ === 'updateNewMessage' || u._ === 'updateNewChannelMessage') && u.message) {
              const p = u.message.peer_id;
              const peerKey = p?.user_id ? `u_${p.user_id}` : p?.channel_id ? `c_${p.channel_id}` : p?.chat_id ? `g_${p.chat_id}` : '';
              if (peerKey) {
                const exists = useDialogsStore.getState().dialogs.some((d) => d.id === peerKey);
                if (exists) {
                  const liveMedia = parseMedia(u.message.media);
                  const preview = u.message.message || getMediaPreviewLabel(liveMedia) || (u.message.action ? 'Service message' : '');
                  if (preview) {
                    updateLastMessage(peerKey, preview, u.message.date, Boolean(u.message.out), false, toDialogMediaMeta(liveMedia));
                  } else {
                    shouldRefresh = true;
                  }
                } else {
                  shouldRefresh = true;
                }
              }
            } else if (u._ === 'updateReadHistoryOutbox' || u._ === 'updateReadHistoryInbox' || u._ === 'updateReadChannelOutbox') {
              // Re-fetch to get latest read_outbox_max_id for tick status
              shouldRefresh = true;
            }
          }
          if (shouldRefresh) scheduleDialogsRefresh(350);
        });
      } catch {
        // MTProto not initialized yet
      }
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      unsub?.();
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
    // loadDialogs is stable via useCallback
  }, [loadDialogs, scheduleDialogsRefresh]);

  // ── Periodic silent refresh every 30 s when visible ──
  useEffect(() => {
    if (!isMTProtoConfigured()) return;
    const iv = setInterval(() => {
      if (!document.hidden) loadDialogs(false);
    }, 30_000);
    return () => clearInterval(iv);
  }, [loadDialogs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dialogs.filter((d) => {
      const matchesTab =
        tab === 'all'      ? true :
        tab === 'personal' ? d.peerType === 'user' :
        tab === 'groups'   ? (d.peerType === 'chat' || Boolean(d.isMegagroup)) :
        tab === 'channels' ? (d.peerType === 'channel' || Boolean(d.isBroadcast)) :
        d.unreadCount > 0;
      if (!matchesTab) return false;
      if (!q) return true;
      return d.title.toLowerCase().includes(q) || d.lastMessage.toLowerCase().includes(q);
    });
  }, [dialogs, tab, searchQuery]);

  const tabCounts = useMemo(() => ({
    personal: dialogs.filter((d) => d.peerType === 'user').length,
    groups:   dialogs.filter((d) => d.peerType === 'chat' || Boolean(d.isMegagroup)).length,
    channels: dialogs.filter((d) => d.peerType === 'channel' || Boolean(d.isBroadcast)).length,
    unread:   dialogs.filter((d) => d.unreadCount > 0).length,
  }), [dialogs]);

  const sections = useMemo(() => {
    if (searchQuery.trim()) return [];
    const startOfDay = (date: Date) => {
      const d = new Date(date);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    };
    const dayMs = 86_400_000;
    const todayStart = startOfDay(new Date());
    const nowYear = new Date().getFullYear();
    const out: Array<{ key: string; label: string; items: RealDialogItem[] }> = [];
    for (const d of filtered) {
      const when = new Date(d.lastMessageDate * 1000);
      const start = startOfDay(when);
      const diffDays = Math.round((todayStart - start) / dayMs);
      const key = `day_${start}`;
      let label: string;
      if (diffDays <= 0) label = 'Today';
      else if (diffDays === 1) label = 'Yesterday';
      else if (diffDays < 7) label = format(when, 'EEEE');
      else label = format(when, when.getFullYear() === nowYear ? 'MMM d' : 'MMM d, yyyy');
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(d);
      else out.push({ key, label, items: [d] });
    }
    return out;
  }, [filtered, searchQuery]);

  const renderDialogRow = (dialog: RealDialogItem) => (
    <DialogRow
      key={dialog.id}
      dialog={dialog}
      isSaved={Boolean(dialog.isSavedMessages || (myUserId && dialog.peerId === myUserId))}
      editMode={editMode}
      selected={selectedIds.includes(dialog.id)}
      onOpen={openDialogFromRow}
      onPrefetch={prefetchFromRow}
      onLongPress={longPressFromRow}
      highlightColor={chatHighlights[dialog.id]}
      highlightBlur={chatHighlightBlur[dialog.id]}
    />
  );

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const openDialogFromRow = useCallback(
    (dialog: RealDialogItem) => {
      if (editMode) toggleSelect(dialog.id);
      else router.push(`/chat/${dialog.id}`);
    },
    [editMode, toggleSelect, router]
  );

  const prefetchFromRow = useCallback(
    (dialog: RealDialogItem) => {
      router.prefetch(`/chat/${dialog.id}`);
      if (isMTProtoConfigured() && getCachedMessages(dialog.id).length === 0) {
        fetchRealHistory(dialog.id, dialog.accessHash || '0', 10, dialog.readOutboxMaxId ?? 0)
          .then((msgs) => {
            if (msgs.length > 0) setCachedMessages(dialog.id, msgs);
          })
          .catch(() => {});
      }
    },
    [router]
  );

  const longPressFromRow = useCallback(
    (dialog: RealDialogItem) => {
      if (!editMode) openPreview(dialog);
    },
    [editMode, openPreview]
  );

  return (
    <div className="flex flex-col h-full min-h-0 bg-tg-bg relative">
      {/* ── v3 Chats Header ── */}
      <div className="px-4 pt-2 pb-1 safe-top bg-tg-bg shrink-0">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1">
          {/* Left: Edit / Done */}
          <button
            onClick={() => {
              setEditMode((v) => !v);
              setSelectedIds([]);
            }}
            className={clsx(
              'justify-self-start -ml-1 min-h-10 px-1 text-[17px] active:opacity-60 transition-opacity',
              editMode ? 'text-tg-blue font-semibold' : 'text-tg-text-secondary font-normal'
            )}
          >
            {editMode ? 'Done' : 'Edit'}
          </button>

          {/* Center: Chats title (toggles stories) */}
          <button
            type="button"
            onClick={() => setStoriesExpanded((v) => !v)}
            className="justify-self-center inline-flex items-center gap-1.5 px-2 py-1 rounded-2xl active:scale-95 transition-transform"
            aria-label="Toggle stories"
          >
            <h1 className="text-tg-text text-[21px] font-extrabold tracking-[-0.02em] leading-none">Chats</h1>
            <ChevronDown
              className={clsx(
                'w-[15px] h-[15px] shrink-0 text-tg-text-secondary transition-transform duration-200 mt-0.5',
                storiesExpanded && 'rotate-180'
              )}
              strokeWidth={2.6}
            />
          </button>

          {/* Right: Contacts, Add Story, New Chat */}
          <div className="justify-self-end flex items-center gap-2">
            <button
              onClick={() => router.push('/contacts')}
              className="w-9 h-9 rounded-full bg-tg-bg-secondary flex items-center justify-center text-tg-text active:bg-tg-surface active:scale-95 transition-all"
              aria-label="Contacts"
              title="Contacts"
            >
              <svg className="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a7 7 0 0 0-7 7v9.5c0 .8.9 1.2 1.5.7l1.6-1.3a1 1 0 0 1 1.3 0l1.2 1.1a1 1 0 0 0 1.4 0l1.1-1a1 1 0 0 1 1.3 0l1.2 1.1a1 1 0 0 0 1.4 0l1.1-1a1 1 0 0 1 1.3-.1l.8.6c.6.5 1.5.1 1.5-.7V10a7 7 0 0 0-7-7Z" />
                <circle cx="9.4" cy="10.6" r="1.15" fill="currentColor" stroke="none" />
                <circle cx="14.6" cy="10.6" r="1.15" fill="currentColor" stroke="none" />
              </svg>
            </button>
            <button
              onClick={() => {
                setStoriesExpanded(true);
                setStoryComposerOpen(true);
              }}
              className="w-9 h-9 rounded-full bg-tg-bg-secondary flex items-center justify-center text-tg-text active:bg-tg-surface active:scale-95 transition-all"
              aria-label="Add story"
              title="Add Story"
            >
              <svg className="w-[21px] h-[21px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="8.6" strokeDasharray="3.4 2.9" />
                <path d="M12 8.6v6.8M8.6 12h6.8" />
              </svg>
            </button>
            <button
              onClick={() => setNewChatOpen(true)}
              className="w-[38px] h-[38px] rounded-full bg-tg-blue flex items-center justify-center text-white active:opacity-80 active:scale-95 transition-all"
              aria-label="New Chat"
              title="New Chat"
            >
              <SquarePen className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        {/* ── Pill search ── */}
        <div className="mt-2 mb-1 relative flex items-center h-11 rounded-full bg-tg-bg-secondary border border-tg-border/30 px-3.5 gap-2 focus-within:border-tg-blue/60 transition-colors">
          <Search className="w-5 h-5 text-tg-text-secondary shrink-0" strokeWidth={2.2} />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                router.push('/search');
              }
            }}
            placeholder="Search"
            className="w-full bg-transparent text-base text-tg-text placeholder:text-tg-text-secondary focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-[22px] h-[22px] rounded-full bg-tg-surface flex items-center justify-center text-tg-text-secondary shrink-0"
              aria-label="Clear search"
            >
              <X className="w-3 h-3" strokeWidth={3} />
            </button>
          )}
        </div>
      </div>

      {/* ── Filter chips ── */}
      <div className="shrink-0 bg-tg-bg flex items-center gap-2 px-4 pt-2.5 pb-1 overflow-x-auto scrollbar-hide">
        {([
          { id: 'all',      label: 'All',      count: 0 },
          { id: 'personal', label: 'Personal', count: tabCounts.personal },
          { id: 'groups',   label: 'Groups',   count: tabCounts.groups },
          { id: 'channels', label: 'Channels', count: tabCounts.channels },
          { id: 'unread',   label: 'Unread',   count: tabCounts.unread },
        ] as { id: Tab; label: string; count: number }[]).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={clsx(
                'shrink-0 h-[34px] px-3.5 rounded-[17px] text-[14.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors',
                active
                  ? 'bg-tg-text text-tg-bg'
                  : 'bg-tg-bg-secondary text-tg-text-secondary active:bg-tg-surface'
              )}
            >
              <span>{t.label}</span>
              {t.count > 0 && (
                <span className={clsx('font-bold tabular-nums', active ? 'text-tg-bg' : 'text-tg-text-secondary')}>
                  {t.count > 99 ? '99+' : t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Stories row (fixed under chips, collapsible via header title) ── */}
      <div
        className={clsx(
          'shrink-0 bg-tg-bg overflow-hidden transition-all duration-300 ease-out',
          storiesExpanded ? 'max-h-[130px] opacity-100 pt-1' : 'max-h-0 opacity-0'
        )}
      >
        <StoriesRow
          stories={stories}
          myStories={myStories}
          myProfile={myProfile}
          composerOpen={storyComposerOpen}
          onOpenComposer={() => setStoryComposerOpen(true)}
          onCloseComposer={() => setStoryComposerOpen(false)}
          onCreateStory={(s) => {
            setMyStories((prev) => {
              const next = [s, ...prev];
              try { localStorage.setItem('tg-my-stories', JSON.stringify(next)); } catch {}
              return next;
            });
          }}
          onDeleteMyStory={(delId) => {
            setMyStories((prev) => {
              const next = prev.filter((x) => x.id !== delId);
              try { localStorage.setItem('tg-my-stories', JSON.stringify(next)); } catch {}
              return next;
            });
          }}
        />
      </div>

      {/* ── Dialog list ── */}
      <div
        onScroll={(e) => {
          if (storiesExpanded && !searchQuery.trim() && e.currentTarget.scrollTop > 12) {
            setStoriesExpanded(false);
          }
        }}
        onWheel={(e) => {
          if (storiesExpanded && !searchQuery.trim() && e.deltaY > 12) {
            setStoriesExpanded(false);
          }
        }}
        className={clsx(
          'flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-hide',
          editMode ? 'pb-16' : 'pb-2'
        )}
      >
        {(!initialized || isLoading) && dialogs.length === 0 && <DialogSkeletonList />}
        {initialized && !isLoading && error && dialogs.length === 0 && (
          <div className="px-6 mt-16 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-full bg-tg-bg-secondary border border-tg-border flex items-center justify-center text-tg-blue">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/>
              </svg>
            </div>
            <p className="text-tg-text-secondary text-sm">{error}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => loadDialogs(true)} className="w-auto px-5 whitespace-nowrap">
                Retry
              </Button>
              <Button size="sm" onClick={() => router.push('/auth')} className="w-auto px-5 whitespace-nowrap">
                Sign In
              </Button>
            </div>
          </div>
        )}
        {initialized && !isLoading && !error && filtered.length === 0 && (
          <div className="px-6 mt-16 flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-tg-bg-secondary border border-tg-border flex items-center justify-center text-tg-text-hint">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/>
              </svg>
            </div>
            <p className="text-tg-text font-semibold text-base">
              {tab === 'all' ? 'No chats yet' : `No ${tab} yet`}
            </p>
          </div>
        )}
        {filtered.length > 0 && (
          <div>
            {searchQuery.trim()
              ? filtered.map((dialog) => renderDialogRow(dialog))
              : sections.map((section) => (
                  <div key={section.key}>
                    <div className="px-5 pt-3.5 pb-1">
                      <span className="text-[12.5px] font-bold uppercase tracking-[0.06em] text-tg-text-hint">
                        {section.label}
                      </span>
                    </div>
                    {section.items.map((dialog) => renderDialogRow(dialog))}
                  </div>
                ))}
          </div>
        )}

        {/* ── Infinite Scroll Sentinel / Load More ── */}
        {filtered.length > 0 && (
          <div ref={sentinelRef} className="py-4 flex flex-col items-center justify-center">
            {isLoadingMore ? (
              <div className="flex items-center gap-2 text-tg-text-hint text-xs py-2">
                <Spinner className="w-4 h-4" />
                <span>Loading more chats...</span>
              </div>
            ) : hasMore ? (
              <button
                type="button"
                onClick={handleLoadMore}
                className="text-xs text-tg-blue hover:text-tg-blue-dark py-1.5 px-3 rounded-full hover:bg-tg-surface transition-colors"
              >
                Load older chats
              </button>
            ) : (
              <p className="text-tg-text-hint/50 text-[11px] py-1">All chats loaded</p>
            )}
          </div>
        )}

        <div className="h-4" />
      </div>

      {editMode && (
        <div className="absolute left-3.5 right-3.5 bottom-3 z-30 h-[50px] rounded-full bg-tg-bg-secondary/95 backdrop-blur-2xl border border-tg-border/30 flex items-center justify-around px-2">
          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              selectedIds.forEach((sid) => updateUnread(sid, 0));
              setEditMode(false);
              setSelectedIds([]);
              toast('Marked as read', 'success');
            }}
            className="text-sm font-semibold text-tg-blue px-3 py-2 rounded-full active:bg-tg-surface disabled:opacity-40 transition-opacity"
          >
            Read ({selectedIds.length})
          </button>
          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              selectedIds.forEach((sid) => {
                const target = dialogs.find((d) => d.id === sid);
                const next = !target?.isMuted;
                useDialogsStore.getState().updateDialogMeta(sid, { isMuted: next });
                if (isMTProtoConfigured() && target) {
                  toggleMuteRealChat(String(target.peerId || target.id), next, target.accessHash).catch(() => {});
                }
              });
              setEditMode(false);
              setSelectedIds([]);
              toast('Updated mute status', 'info');
            }}
            className="text-sm font-semibold text-tg-text px-3 py-2 rounded-full active:bg-tg-surface disabled:opacity-40 transition-opacity"
          >
            Mute
          </button>
          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              setDialogs(dialogs.filter((d) => !selectedIds.includes(d.id)));
              setEditMode(false);
              setSelectedIds([]);
              toast('Removed from list', 'info');
            }}
            className="text-sm font-semibold text-[#FF453A] px-3 py-2 rounded-full active:bg-rose-500/10 disabled:opacity-40 transition-opacity"
          >
            Delete
          </button>
        </div>
      )}

      <NewChatModal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onCreated={() => {
          loadDialogs(true);
        }}
      />

      {/* Chat Preview + Context Menu Modal */}
      {previewDialog && (
        <div
          onClick={() => {
            // Ignore the synthetic click produced when the long-press finger is released
            if (Date.now() - previewOpenedAtRef.current < 350) return;
            setPreviewDialog(null);
          }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] max-h-[90vh] flex flex-col gap-2.5 animate-in fade-in zoom-in-95"
          >
            {/* Chat Preview Card */}
            <div className="w-full bg-tg-bg rounded-3xl border border-tg-border/40  overflow-hidden flex flex-col">
              <button
                onClick={() => {
                  const target = previewDialog.id;
                  setPreviewDialog(null);
                  router.push(`/chat/${target}`);
                }}
                className="w-full px-4 py-3 border-b border-tg-border/35 bg-tg-bg-secondary/90 flex items-center gap-3 text-left active:bg-tg-surface transition-colors"
              >
                <Avatar
                  chatId={previewDialog.id}
                  src={previewDialog.avatarUrl}
                  letters={previewDialog.avatarLetters}
                  color={previewDialog.avatarColor}
                  online={previewDialog.isOnline}
                  size="sm"
                  peerType={previewDialog.peerType}
                  peerId={previewDialog.peerId}
                  accessHash={previewDialog.accessHash}
                  hasPhoto={previewDialog.hasPhoto}
                  photoId={previewDialog.photoId}
                  dcId={previewDialog.dcId}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-tg-text text-sm font-bold truncate">{previewDialog.title}</p>
                  <p className="text-tg-blue text-xs font-medium capitalize">
                    {previewDialog.isOnline ? 'online' : previewDialog.peerType}
                  </p>
                </div>
                <span className="text-xs text-tg-blue font-semibold px-2.5 py-1 rounded-full bg-tg-blue/10">
                  Open
                </span>
              </button>

              <div
                ref={previewScrollRef}
                className="p-3.5 bg-tg-bg-tertiary h-[300px] sm:h-[360px] overflow-y-auto space-y-2"
              >
                {previewLoading && previewMessages.length === 0 ? (
                  <div className="h-full flex flex-col justify-end gap-2">
                    <div className="flex justify-center py-4">
                      <Spinner />
                    </div>
                    {previewDialog.lastMessage && (
                      <div className="flex justify-start">
                        <div className="bg-tg-bg-secondary border border-tg-border rounded-2xl rounded-bl-[4px] px-3.5 py-2.5 max-w-[85%]">
                          <p className="text-tg-text text-sm leading-relaxed">{previewDialog.lastMessage}</p>
                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-tg-text-hint">
                            <span>{formatDialogTime(previewDialog.lastMessageDate)}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : previewMessages.length === 0 ? (
                  <div className="h-full flex flex-col justify-end">
                    <div className="bg-tg-bg-secondary border border-tg-border rounded-2xl rounded-bl-[4px] px-3.5 py-2.5 max-w-[85%]">
                      <p className="text-tg-text text-sm leading-relaxed">{previewDialog.lastMessage || 'No messages'}</p>
                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-tg-text-hint">
                        <span>{formatDialogTime(previewDialog.lastMessageDate)}</span>
                        {previewDialog.lastMessageOut && (
                          <TelegramTicks variant={previewDialog.lastMessageRead ? 'double' : 'single'} className="w-3.5 h-2.5 text-tg-blue shrink-0" />
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  previewMessages.map((m) => {
                    if (m.isService) {
                      return (
                        <div key={m.id} className="flex justify-center my-1">
                          <span className="px-3 py-1 rounded-full bg-tg-bg-secondary/90 border border-tg-border text-tg-text-secondary text-[11px]">
                            {m.text}
                          </span>
                        </div>
                      );
                    }
                    const time = formatDialogTime(m.date);
                    const hasHeader = Boolean(m.forwardedFrom);
                    const isEdgePhoto = Boolean(m.media && !m.text && !hasHeader && (m.media.kind === 'photo' || m.media.kind === 'sticker'));
                    const hasCaption = Boolean(m.media && m.text);
                    const hasPhotoHeader = Boolean((hasCaption || hasHeader) && (m.media?.kind === 'photo' || m.media?.kind === 'video'));
                    return (
                      <div key={m.id} className={`flex ${m.out ? 'justify-end' : 'justify-start'}`}>
                        <div
                          style={m.out ? { background: 'var(--tg-bubble, var(--tg-blue))' } : undefined}
                          className={`rounded-2xl max-w-[85%] overflow-hidden ${
                            isEdgePhoto
                              ? 'p-0 bg-transparent'
                              : m.out
                              ? `text-white rounded-br-[4px] ${hasPhotoHeader ? 'p-0' : 'px-3.5 py-2'}`
                              : `bg-tg-bg-secondary border border-tg-border text-tg-text rounded-bl-[4px] ${hasPhotoHeader ? 'p-0' : 'px-3.5 py-2'}`
                          }`}
                        >
                          {m.forwardedFrom && (
                            <p className={`text-[11px] font-medium mb-0.5 truncate ${hasPhotoHeader ? 'px-3 pt-2 pb-1' : ''} ${m.out ? 'text-white/85' : 'text-tg-blue'}`}>
                              Forwarded from <span className="font-semibold">{m.forwardedFrom.name}</span>
                            </p>
                          )}
                          {m.media && (
                            <PreviewMedia
                              media={m.media}
                              hasCaption={hasCaption}
                              hasHeader={hasHeader}
                              time={time}
                              isOut={m.out}
                              status={m.status}
                            />
                          )}
                          {m.text && (
                            <div className={hasPhotoHeader ? 'px-3 py-1.5' : ''}>
                              <p className="text-sm leading-relaxed break-words [overflow-wrap:anywhere] whitespace-pre-wrap">{m.text}</p>
                            </div>
                          )}
                          {!isEdgePhoto && (
                            <div
                              className={`flex items-center justify-end gap-1 mt-0.5 text-[10px] ${
                                hasPhotoHeader ? 'px-3 pb-1.5' : ''
                              } ${m.out ? 'text-white/75' : 'text-tg-text-hint'}`}
                            >
                              <span>{time}</span>
                              {m.out && (
                                <TelegramTicks
                                  variant={m.status === 'read' ? 'double' : 'single'}
                                  className="w-3.5 h-2.5 text-sky-200 shrink-0"
                                />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Context Actions Card */}
            <div className="w-full bg-tg-bg-secondary border border-tg-border/40 rounded-2xl overflow-hidden  divide-y divide-tg-border/35">
              <button
                onClick={async () => {
                  const d = previewDialog;
                  const markRead = d.unreadCount > 0;
                  setPreviewDialog(null);
                  updateUnread(d.id, markRead ? 0 : 1);
                  if (isMTProtoConfigured()) {
                    try {
                      if (markRead) {
                        await markHistoryRead(d.id, d.topMessageId || 0, d.accessHash || '0');
                      } else {
                        await markDialogUnread(d.id, true, d.accessHash || '0');
                      }
                    } catch {
                      toast('Could not update read state', 'error');
                    }
                  }
                }}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm text-tg-text hover:bg-tg-surface active:bg-tg-surface transition-colors text-left"
              >
                <MessageCircle className="w-4 h-4 text-tg-blue" />
                <span>{previewDialog.unreadCount > 0 ? 'Mark as Read' : 'Mark as Unread'}</span>
              </button>
              <button
                onClick={async () => {
                  const d = previewDialog;
                  const nextPinned = !d.isPinned;
                  setPreviewDialog(null);
                  useDialogsStore.getState().updateDialogMeta(d.id, { isPinned: nextPinned });
                  if (isMTProtoConfigured()) {
                    try {
                      await toggleDialogPin(d.id, nextPinned, d.accessHash || '0');
                    } catch {
                      useDialogsStore.getState().updateDialogMeta(d.id, { isPinned: !nextPinned });
                      toast('Could not update pin', 'error');
                    }
                  }
                }}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm text-tg-text hover:bg-tg-surface active:bg-tg-surface transition-colors text-left"
              >
                <Pin className="w-4 h-4 text-tg-blue" />
                <span>{previewDialog.isPinned ? 'Unpin' : 'Pin to Top'}</span>
              </button>
              <button
                onClick={async () => {
                  const nextMuted = !previewDialog.isMuted;
                  useDialogsStore.getState().updateDialogMeta(previewDialog.id, { isMuted: nextMuted });
                  if (isMTProtoConfigured()) {
                    await toggleMuteRealChat(String(previewDialog.peerId || previewDialog.id), nextMuted, previewDialog.accessHash).catch(() => {});
                  }
                  toast(nextMuted ? 'Chat muted' : 'Notifications unmuted', 'info');
                  setPreviewDialog(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm text-tg-text hover:bg-tg-surface active:bg-tg-surface transition-colors text-left"
              >
                {previewDialog.isMuted ? <Bell className="w-4 h-4 text-tg-blue" /> : <BellOff className="w-4 h-4 text-tg-text-secondary" />}
                <span>{previewDialog.isMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                onClick={() => {
                  toast('Add to Folder coming soon', 'info');
                  setPreviewDialog(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm text-tg-text hover:bg-tg-surface active:bg-tg-surface transition-colors text-left"
              >
                <FolderPlus className="w-4 h-4 text-tg-blue" />
                <span>Add to Folder</span>
              </button>
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-sm text-tg-text">Highlight</span>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDialogHighlight(previewDialog.id, 'theme');
                      setPreviewDialog(null);
                    }}
                    className={`w-6 h-6 rounded-full bg-gradient-to-br from-[#0A84FF] to-[#6366F1] text-white text-[9px] font-extrabold flex items-center justify-center border-2 transition-transform active:scale-90 ${
                      chatHighlights[previewDialog.id] === 'theme' ? 'border-tg-text scale-110' : 'border-transparent'
                    }`}
                    title="Theme accent"
                    aria-label="Theme accent highlight"
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDialogHighlight(previewDialog.id, 'gray');
                      setPreviewDialog(null);
                    }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform active:scale-90 ${
                      chatHighlights[previewDialog.id] === 'gray' ? 'border-tg-text scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: 'var(--hl-neutral, #8E8E93)' }}
                    title="Simple gray"
                    aria-label="Simple gray highlight"
                  />
                  {['#f59e0b', '#10b981', '#0ea5e9', '#f43f5e', '#8b5cf6', '#f97316'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => {
                        setDialogHighlight(previewDialog.id, col);
                        setPreviewDialog(null);
                      }}
                      className={`w-6 h-6 rounded-full border-2 transition-transform active:scale-90 ${
                        chatHighlights[previewDialog.id] === col ? 'border-tg-text scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: col }}
                      aria-label={`Highlight ${col}`}
                    />
                  ))}
                  <label
                    className="w-6 h-6 rounded-full border border-tg-border/40 cursor-pointer overflow-hidden flex items-center justify-center bg-gradient-to-tr from-rose-500 via-amber-400 to-sky-500 active:scale-90 transition-transform"
                    title="Custom color"
                    aria-label="Custom color"
                  >
                    <input
                      type="color"
                      className="opacity-0 w-0 h-0 absolute"
                      value={
                        chatHighlights[previewDialog.id]?.startsWith('#')
                          ? chatHighlights[previewDialog.id]
                          : '#0ea5e9'
                      }
                      onChange={(e) => {
                        setDialogHighlight(previewDialog.id, e.target.value);
                      }}
                    />
                  </label>
                  <label
                    className="w-6 h-6 rounded-full bg-tg-surface border border-tg-border/30 cursor-pointer flex items-center justify-center active:scale-90 transition-transform"
                    title="Custom image"
                    aria-label="Custom image"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-tg-text-secondary" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file || !previewDialog) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            setDialogHighlight(previewDialog.id, reader.result);
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {chatHighlights[previewDialog.id] && (
                    <button
                      type="button"
                      onClick={() => {
                        setDialogHighlight(previewDialog.id, null);
                        setPreviewDialog(null);
                      }}
                      className="w-6 h-6 rounded-full bg-tg-surface text-tg-text-secondary text-[10px] font-bold flex items-center justify-center"
                      aria-label="Clear highlight"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
              {(chatHighlights[previewDialog.id]?.startsWith('data:image') ||
                chatHighlights[previewDialog.id]?.startsWith('http')) && (
                <div className="px-4 pb-3 -mt-1 flex items-center gap-3">
                  <span className="text-xs text-tg-text-secondary shrink-0">Blur</span>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={1}
                    value={chatHighlightBlur[previewDialog.id] ?? 10}
                    onChange={(e) => setDialogHighlightBlur(previewDialog.id, Number(e.target.value))}
                    className="flex-1 accent-tg-blue"
                    aria-label="Highlight background blur"
                  />
                  <span className="text-[11px] font-mono text-tg-text-secondary tabular-nums w-9 text-right">
                    {chatHighlightBlur[previewDialog.id] ?? 10}px
                  </span>
                </div>
              )}
              <button
                onClick={async () => {
                  const d = previewDialog;
                  if (isMTProtoConfigured()) {
                    try {
                      await clearRealHistory(d.id, d.accessHash || '0', true);
                    } catch {
                      toast('Could not delete chat', 'error');
                      return;
                    }
                  }
                  setDialogs(useDialogsStore.getState().dialogs.filter((x) => x.id !== d.id));
                  setPreviewDialog(null);
                  toast('Chat removed from list', 'info');
                }}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm text-rose-500 hover:bg-rose-500/10 active:bg-rose-500/10 transition-colors text-left"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DialogMediaBadge({ media, lastMessage, inView = true }: { media?: DialogMediaMeta; lastMessage?: string; inView?: boolean }) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => {
    if (!media) return null;
    return getMediaUrlSync(
      {
        kind: media.kind,
        id: media.id,
        accessHash: media.accessHash,
        fileReference: media.fileReference ? new Uint8Array(media.fileReference) : undefined,
        dcId: media.dcId,
        thumbSize: media.thumbSize,
        mimeType: media.mimeType,
        fileName: media.fileName,
      } as any,
      true
    );
  });

  const canThumb = Boolean(
    media &&
      isMTProtoConfigured() &&
      (media.kind === 'photo' ||
        (media.kind === 'video' && Boolean(media.thumbSize)) ||
        (media.kind === 'sticker' &&
          (media.mimeType?.startsWith('image/') || media.mimeType === 'application/x-tgsticker')))
  );

  useEffect(() => {
    if (!canThumb || !media) {
      setThumbUrl(null);
      return;
    }
    if (!inView) return;
    let active = true;
    downloadMediaUrl(
      {
        kind: media.kind,
        id: media.id,
        accessHash: media.accessHash,
        fileReference: media.fileReference ? new Uint8Array(media.fileReference) : undefined,
        dcId: media.dcId,
        thumbSize: media.thumbSize,
        mimeType: media.mimeType,
        fileName: media.fileName,
      },
      true
    ).then((u) => {
      if (active && u) setThumbUrl(u);
    });
    return () => { active = false; };
  }, [canThumb, media, inView]);

  const lastMsg = typeof lastMessage === 'string' ? lastMessage : '';

  const kind =
    media?.kind ??
    (lastMsg === 'Photo' || lastMsg.startsWith('Photo, ') || lastMsg.startsWith('Photo: ')
      ? 'photo'
      : lastMsg === 'Video' || lastMsg.startsWith('Video, ') || lastMsg.startsWith('Video: ')
      ? 'video'
      : lastMsg === 'Voice message'
      ? 'voice'
      : lastMsg.startsWith('Sticker')
      ? 'sticker'
      : lastMsg === 'Location'
      ? 'geo'
      : lastMsg.startsWith('Contact:')
      ? 'contact'
      : lastMsg.startsWith('Poll:')
      ? 'poll'
      : lastMsg === 'Document' || lastMsg === 'File'
      ? 'document'
      : undefined);

  if (!kind) return null;

  if (thumbUrl) {
    return (
      <img
        src={thumbUrl}
        alt=""
        className="inline-block w-[18px] h-[18px] rounded-[4px] object-cover align-text-bottom mr-1.5 bg-tg-surface shrink-0"
      />
    );
  }

  const iconProps = 'inline-block w-4 h-4 text-tg-text-secondary align-text-bottom mr-1.5 shrink-0';
  if (kind === 'photo') return <ImageIcon className={iconProps} />;
  if (kind === 'video') return <Film className={iconProps} />;
  if (kind === 'voice') return <Mic className={iconProps} />;
  if (kind === 'sticker') return <Smile className={iconProps} />;
  if (kind === 'geo') return <MapPin className={iconProps} />;
  if (kind === 'contact') return <UserIcon className={iconProps} />;
  if (kind === 'poll') return <BarChart2 className={iconProps} />;
  if (kind === 'webpage') return <Link2 className={iconProps} />;
  return <FileText className={iconProps} />;
}

function renderDialogLastMessage(text: string | null | undefined, unreadCount: number) {
  if (!text || typeof text !== 'string') {
    return <span className="text-tg-text-hint text-[13px]">No messages</span>;
  }
  if (text === '[Media]') {
    return <span className="font-bold text-tg-text">Media</span>;
  }

  const MEDIA_LABELS = [
    'Photo',
    'Video',
    'Voice message',
    'Video message',
    'Sticker',
    'GIF',
    'Document',
    'File',
    'Location',
    'Contact',
    'Poll',
    'Service message',
  ];

  const formatChunk = (chunk: string) => {
    for (const label of MEDIA_LABELS) {
      if (chunk === label) {
        return <span className="font-bold text-tg-text">{label}</span>;
      }
      if (chunk.startsWith(label + ', ') || chunk.startsWith(label + ': ')) {
        const rest = chunk.slice(label.length);
        return (
          <>
            <span className="font-bold text-tg-text">{label}</span>
            <span className={unreadCount > 0 ? 'text-tg-text' : 'text-tg-text-secondary'}>{rest}</span>
          </>
        );
      }
    }
    return null;
  };

  const direct = formatChunk(text);
  if (direct) return direct;

  const colonIdx = text.indexOf(': ');
  if (colonIdx > 0 && colonIdx < 30) {
    const sender = text.slice(0, colonIdx);
    const content = text.slice(colonIdx + 2);
    const mediaChunk = formatChunk(content);
    if (mediaChunk) {
      return (
        <>
          <span className="text-tg-text-secondary">{sender}: </span>
          {mediaChunk}
        </>
      );
    }
  }

  return (
    <span className={unreadCount > 0 ? 'text-tg-text/95' : 'text-tg-text-secondary'}>
      {text}
    </span>
  );
}

const DialogRow = memo(function DialogRow({
  dialog,
  isSaved = false,
  editMode = false,
  selected = false,
  onOpen,
  onPrefetch,
  onLongPress,
  highlightColor,
  highlightBlur = 10,
}: {
  dialog: RealDialogItem;
  isSaved?: boolean;
  editMode?: boolean;
  selected?: boolean;
  onOpen: (dialog: RealDialogItem) => void;
  onPrefetch?: (dialog: RealDialogItem) => void;
  onLongPress: (dialog: RealDialogItem) => void;
  highlightColor?: string;
  highlightBlur?: number;
}) {
  const { ref: rowRef, inView } = useInView<HTMLDivElement>('320px');
  const [isExpanded, setIsExpanded] = useState(false);
  const [forumTopics, setForumTopics] = useState<string[]>(
    () => (dialog.isForum ? forumPreviewCache.get(dialog.id) ?? [] : [])
  );

  useEffect(() => {
    if (!inView || !dialog.isForum || forumPreviewCache.has(dialog.id)) return;
    let cancelled = false;
    const svc = new ChannelsService({ call: mtprotoCall } as any);
    svc
      .getForumTopics(dialog.peerId, dialog.accessHash ?? '0', { limit: 4 })
      .then((res: any) => {
        if (cancelled) return;
        const titles: string[] = (res?.topics ?? [])
          .filter((t: any) => t && t._ === 'forumTopic' && t.title)
          .map((t: any) => String(t.title));
        if (titles.length > 0) {
          forumPreviewCache.set(dialog.id, titles);
          setForumTopics(titles);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [inView, dialog.id, dialog.isForum, dialog.peerId, dialog.accessHash]);
  const time = formatDialogTime(dialog.lastMessageDate);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearRowTimers = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
  };
  const displayTitle = isSaved ? 'Saved Messages' : dialog.title;
  const lastMsgStr = typeof dialog.lastMessage === 'string' ? dialog.lastMessage : '';
  // Single-line previews clip early, so show the expand affordance for anything longer than a line.
  const hasExpandable = lastMsgStr.trim().length > 40;

  const isImageHighlight =
    Boolean(highlightColor) &&
    (highlightColor!.startsWith('data:image') || highlightColor!.startsWith('http'));
  const isColorHighlight = Boolean(highlightColor) && !isImageHighlight;
  const highlightStyle: CSSProperties | undefined = isColorHighlight
    ? ({
        '--hl':
          highlightColor === 'theme'
            ? 'var(--tg-blue)'
            : highlightColor === 'gray'
            ? 'var(--hl-neutral, #8E8E93)'
            : highlightColor,
      } as CSSProperties)
    : isImageHighlight
    ? ({ '--hl-img-blur': `${highlightBlur}px` } as CSSProperties)
    : undefined;

  return (
    <div
      ref={rowRef}
      role="button"
      tabIndex={0}
      data-dialog-row="true"
      style={highlightStyle}
      onClick={() => onOpen(dialog)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(dialog);
        }
      }}
      onMouseEnter={() => onPrefetch?.(dialog)}
      onContextMenu={(e) => { e.preventDefault(); onLongPress(dialog); }}
      onTouchStart={() => {
        clearRowTimers();
        // Defer prefetch so scrolling gestures don't trigger route chunks + history RPCs.
        prefetchTimerRef.current = setTimeout(() => onPrefetch?.(dialog), 250);
        timerRef.current = setTimeout(() => onLongPress(dialog), 450);
      }}
      onTouchEnd={clearRowTimers}
      onTouchMove={clearRowTimers}
      className={clsx(
        'dialog-row relative flex items-center gap-[13px] text-left cursor-pointer select-none transition-colors overflow-hidden',
        dialog.isPinned
          ? 'w-[calc(100%-1.5rem)] bg-tg-bg-secondary rounded-[22px] mx-3 my-1 px-3 py-2.5 active:bg-tg-surface/70'
          : 'w-full px-4 py-[7.5px] active:bg-tg-surface/50',
        isColorHighlight && 'dialog-row-hl',
        isImageHighlight && 'dialog-row-hl-img'
      )}
    >
      {isColorHighlight && <span aria-hidden className="dialog-row-hl-wash" />}
      {isImageHighlight && (
        <>
          <span
            aria-hidden
            className="dialog-row-hl-photo"
            style={{ '--hl-img': `url(${highlightColor})` } as CSSProperties}
          />
          <span aria-hidden className="dialog-row-hl-scrim" />
        </>
      )}
      {editMode && (
        <div
          className={clsx(
            'w-6 h-6 rounded-full border-[1.8px] flex items-center justify-center shrink-0 transition-colors',
            selected ? 'bg-tg-blue border-tg-blue text-white' : 'border-tg-text-hint'
          )}
        >
          {selected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
        </div>
      )}

      <Avatar
        chatId={dialog.id}
        src={dialog.avatarUrl}
        letters={dialog.avatarLetters}
        color={dialog.avatarColor}
        online={dialog.isOnline}
        isSavedMessages={isSaved}
        size="list"
        roundedClass={dialog.isForum ? 'rounded-xl' : 'rounded-full'}
        peerType={dialog.peerType}
        peerId={dialog.peerId}
        accessHash={dialog.accessHash}
        hasPhoto={dialog.hasPhoto}
        photoId={dialog.photoId}
        dcId={dialog.dcId}
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1 min-w-0 flex-1">
            <span className="text-tg-text font-bold truncate text-[16.5px] tracking-[-0.01em] leading-[1.3]">
              {displayTitle}
            </span>
            {dialog.isMuted && (
              <VolumeX className="w-[15px] h-[15px] text-tg-text-secondary shrink-0" />
            )}
          </div>
          <span suppressHydrationWarning className="text-tg-text-secondary text-[13px] font-medium leading-none tabular-nums shrink-0">
            {time}
          </span>
        </div>

        {dialog.isForum && (
          <div className="flex items-center gap-1.5 overflow-hidden mt-1 mb-0.5">
            {(forumTopics.length > 0 ? forumTopics : ['General']).map((title, idx) => (
              <span
                key={`${title}-${idx}`}
                className="inline-flex items-center gap-1 h-6 px-2 rounded-lg bg-tg-surface text-[12.5px] font-medium text-tg-text shrink-0 max-w-[200px]"
              >
                <span className="text-tg-text-secondary font-bold">#</span>
                <span className="truncate">{title}</span>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 min-w-0 mt-px">
          <div
            className={clsx(
              'text-[15px] flex-1 min-w-0 text-left break-words [overflow-wrap:anywhere] transition-all',
              dialog.unreadCount > 0 ? 'text-tg-text/95' : 'text-tg-text-secondary',
              isExpanded
                ? 'line-clamp-none whitespace-pre-line leading-relaxed py-0.5'
                : 'line-clamp-1 leading-[1.35]'
            )}
          >
            {dialog.lastMessageMedia?.kind === 'document' ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-tg-surface text-tg-text text-[12.5px] font-medium align-middle max-w-full">
                <DialogMediaBadge media={dialog.lastMessageMedia} lastMessage={dialog.lastMessage} inView={inView} />
                <span className="truncate">{renderDialogLastMessage(dialog.lastMessage, dialog.unreadCount)}</span>
              </span>
            ) : dialog.lastMessageMedia?.kind === 'voice' ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-tg-surface text-tg-blue text-[12px] font-medium align-middle">
                <DialogMediaBadge media={dialog.lastMessageMedia} lastMessage={dialog.lastMessage} inView={inView} />
                <span>Voice</span>
                <span className="inline-flex items-center gap-0.5 opacity-80">
                  {[3, 6, 4, 8, 5, 7, 3].map((h, i) => (
                    <span key={i} className="w-0.5 bg-current rounded-full" style={{ height: `${h * 1.5}px` }} />
                  ))}
                </span>
              </span>
            ) : (
              <>
                <DialogMediaBadge media={dialog.lastMessageMedia} lastMessage={dialog.lastMessage} inView={inView} />
                {renderDialogLastMessage(dialog.lastMessage, dialog.unreadCount)}
              </>
            )}
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            {dialog.unreadCount > 0 && (
              <span
                className={clsx(
                  'min-w-[26px] h-[26px] px-[7px] rounded-[13px] inline-flex items-center justify-center text-[14.5px] font-bold leading-none tabular-nums tracking-[-0.02em]',
                  dialog.isMuted ? 'bg-tg-text-hint/50 text-white' : 'bg-tg-blue text-white'
                )}
              >
                {dialog.unreadCount > 99 ? '99+' : dialog.unreadCount}
              </span>
            )}
            {dialog.unreadCount === 0 && dialog.lastMessageOut && (
              dialog.lastMessageRead ? (
                <TelegramTicks variant="double" className="w-[19px] h-3.5 text-tg-green shrink-0" />
              ) : (
                <TelegramTicks variant="single" className="w-4 h-3.5 text-tg-text-hint shrink-0" />
              )
            )}
            {dialog.isPinned && (
              <Star className="w-[17px] h-[17px] text-tg-text-secondary shrink-0" strokeWidth={1.9} />
            )}
          </div>

          {hasExpandable && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded((v) => !v);
              }}
              className="-mb-0.5 w-5 h-5 rounded-full flex items-center justify-center text-tg-text-hint hover:text-tg-text active:scale-90 transition-all shrink-0"
              title={isExpanded ? 'Collapse' : 'Expand preview'}
              aria-label={isExpanded ? 'Collapse' : 'Expand preview'}
            >
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 text-tg-blue" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
