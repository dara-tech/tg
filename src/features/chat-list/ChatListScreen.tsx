'use client';
import { ChannelsService } from '@/services/channels.service';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';

const forumPreviewCache = new Map<string, string[]>();
import { useState, useEffect, useRef, useCallback, useMemo, memo, type ComponentType, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useInView } from '@/hooks/useInView';
import clsx from 'clsx';
import {
  ArrowUpRight,
  BarChart2,
  Bell,
  BellOff,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  Mic,
  Pencil,
  Pin,
  Play,
  RotateCw,
  Search,
  Smile,
  SquarePen,
  Trash2,
  User as UserIcon,
  UsersRound,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar }     from '@/components/ui/Avatar';
import { TelegramTicks } from '@/components/ui/TelegramTicks';
import { Badge }      from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button }     from '@/components/ui/Button';
import { Input }      from '@/components/ui/Input';
import { DialogSkeletonList } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { toast }      from '@/components/ui/Toast';
import { StoriesRow } from './StoriesRow';
import { NewChatModal } from './NewChatModal';
import {
  MEETING_DURATIONS,
  MEETING_REMINDS,
  defaultMeetingDraft,
  meetingDayOptions,
  meetingDurationLabel,
  meetingLongLabel,
  meetingRemindLabel,
  meetingShortLabel,
  meetingSummary,
  meetingTitle,
  readChatMeetings,
  removeChatMeeting,
  saveChatMeeting,
  syncMeetingReminders,
  type ChatMeeting,
  type MeetingDraft,
} from './chatMeetings';
import { useAuthStore } from '@/store/auth.store';
import { useDialogsStore, type DialogMediaMeta } from '@/store/dialogs.store';
import { getCachedMessages, setCachedMessages } from '@/core/storage/messages';
import { onMTProtoUpdate } from '@/core/telegram/mtproto.client';
import { createRealChannel, createRealGroup, clearRealHistory, downloadMediaUrl, fetchRealDialogs, fetchRealHistory, fetchRealStories, getMediaPreviewLabel, getMediaUrlSync, isMTProtoConfigured, markDialogUnread, markHistoryRead, parseMedia, toDialogMediaMeta, toggleDialogPin, toggleMuteRealChat, type MediaAttachment, type RawMedia, type RealDialogItem, type RealMessageItem, type RealStoryItem } from '@/services/telegram.real';
import { format, isToday, differenceInCalendarDays } from 'date-fns';

type Tab = 'all' | 'personal' | 'groups' | 'channels' | 'unread';
type RowAction = 'read' | 'pin' | 'mute' | 'delete';

const VOICE_WAVE_BARS: Array<{ h: number; o: number }> = [
  { h: 4, o: 1 },
  { h: 7, o: 1 },
  { h: 11, o: 0.95 },
  { h: 6, o: 0.9 },
  { h: 13, o: 0.85 },
  { h: 9, o: 0.75 },
  { h: 5, o: 0.65 },
  { h: 10, o: 0.55 },
  { h: 4, o: 0.42 },
];

function formatVoiceDuration(seconds?: number): string {
  const total = typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

const VoicePreviewChip = memo(function VoicePreviewChip({
  duration,
  heard,
  sending = false,
}: {
  duration?: number;
  heard: boolean;
  sending?: boolean;
}) {
  const hasDuration = typeof duration === 'number' && Number.isFinite(duration) && duration > 0;
  const loading = !sending && !hasDuration;
  const muted = heard && !sending && hasDuration;
  const durLabel = hasDuration ? formatVoiceDuration(duration) : '···';
  const ariaLabel = sending
    ? 'Voice message, sending'
    : loading
    ? 'Voice message, loading'
    : `Voice message, ${heard ? '' : 'new, '}${durLabel}`;
  return (
    <span
      role="img"
      aria-label={ariaLabel}
      className={clsx(
        'inline-flex items-center h-7 pl-[3px] pr-2.5 rounded-full align-middle max-w-full shrink-0 select-none border',
        muted
          ? 'bg-tg-surface/55 border-tg-border'
          : 'bg-gradient-to-b from-emerald-500/[0.26] to-emerald-500/[0.12] border-emerald-400/20'
      )}
    >
      <span
        className={clsx(
          'w-[22px] h-[22px] rounded-full flex items-center justify-center shrink-0',
          muted
            ? 'bg-tg-surface text-[#5FD8B1] border border-emerald-400/15'
            : 'bg-gradient-to-br from-[#26C594] to-[#0A7A56] text-white'
        )}
      >
        {sending ? (
          <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2.4} aria-hidden="true" />
        ) : (
          <Mic className="w-3 h-3" strokeWidth={2.4} aria-hidden="true" />
        )}
      </span>
      <span
        aria-hidden="true"
        className={clsx(
          'inline-flex items-center gap-[2.5px] h-3.5 ml-[7px]',
          muted ? 'text-emerald-400 opacity-50' : 'text-emerald-300',
          (sending || loading) && 'animate-pulse'
        )}
      >
        {VOICE_WAVE_BARS.map((bar, i) => (
          <span
            key={i}
            className="block w-[2.5px] rounded-[2px] bg-current"
            style={{ height: `${bar.h}px`, opacity: bar.o }}
          />
        ))}
      </span>
      <span
        aria-hidden="true"
        className={clsx(
          'ml-[7px] text-[12.5px] font-bold leading-none tracking-[0.01em] tabular-nums',
          muted ? 'text-tg-text-secondary' : 'text-emerald-200'
        )}
      >
        {durLabel}
      </span>
    </span>
  );
});

type DocumentChipState = 'unread' | 'heard' | 'sending' | 'failed';

function splitDocumentName(name: string): { base: string; ext: string } {
  const match = name.match(/^(.*?)(\.[A-Za-z0-9]{1,8})$/);
  if (!match || !match[1]) return { base: name, ext: '' };
  return { base: match[1], ext: match[2] };
}

function formatDocumentSize(bytes?: number): string | undefined {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return undefined;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace(/\.00$/, '')} GB`;
}

const DocumentPreviewChip = memo(function DocumentPreviewChip({
  fileName,
  size,
  state,
  progress,
}: {
  fileName?: string;
  size?: number;
  state: DocumentChipState;
  progress?: number;
}) {
  const name = fileName?.trim() || 'Document';
  const { base, ext } = splitDocumentName(name);
  const rawLabel = ext ? ext.slice(1).toUpperCase() : '';
  const anchorText = rawLabel.length > 0 && rawLabel.length <= 4 ? rawLabel : '';
  const sizeLabel = formatDocumentSize(size);
  const pctLabel = `${Math.max(0, Math.min(100, Math.round(progress ?? 0)))}%`;

  const bright = state === 'unread' || state === 'sending';
  const muted = state === 'heard';
  const metaLabel = state === 'sending' ? pctLabel : state === 'failed' ? 'Tap to retry' : sizeLabel;

  const ariaLabel =
    state === 'sending'
      ? `Document, ${name}, sending ${pctLabel}`
      : state === 'failed'
      ? `Document, ${name}, not sent`
      : anchorText
      ? `Document ${anchorText}, ${name}${sizeLabel ? `, ${sizeLabel}` : ''}${state === 'unread' ? ', new' : ''}`
      : `Document, ${name}${sizeLabel ? `, ${sizeLabel}` : ''}${state === 'unread' ? ', new' : ''}`;

  return (
    <span
      role="img"
      aria-label={ariaLabel}
      className={clsx(
        'inline-flex items-center h-7 pl-[3px] pr-2.5 rounded-full align-middle max-w-full min-w-0 shrink select-none border',
        bright
          ? 'bg-gradient-to-b from-emerald-500/[0.26] to-emerald-500/[0.12] border-emerald-400/20'
          : muted
          ? 'bg-tg-surface/55 border-tg-border'
          : 'bg-rose-500/[0.14] border-rose-400/[0.28]'
      )}
    >
      <span
        className={clsx(
          'w-[22px] h-[22px] rounded-full flex items-center justify-center shrink-0',
          bright
            ? 'bg-gradient-to-br from-[#26C594] to-[#0A7A56] text-white'
            : muted
            ? 'bg-tg-surface text-[#5FD8B1] border border-emerald-400/15'
            : 'bg-rose-600/90 text-white'
        )}
      >
        {state === 'sending' ? (
          <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2.4} aria-hidden="true" />
        ) : state === 'failed' ? (
          <RotateCw className="w-3 h-3" strokeWidth={2.4} aria-hidden="true" />
        ) : anchorText ? (
          <span className="text-[7.5px] font-extrabold leading-none tracking-[0.02em]">{anchorText}</span>
        ) : (
          <FileText className="w-3 h-3" strokeWidth={2.2} aria-hidden="true" />
        )}
      </span>
      <span
        aria-hidden="true"
        className={clsx(
          'inline-flex min-w-0 overflow-hidden ml-[7px] text-[12.5px] font-semibold leading-none tracking-[-0.005em]',
          bright ? 'text-[#EAF7F1]' : muted ? 'text-tg-text-secondary' : 'text-rose-100'
        )}
      >
        <span className="min-w-0 truncate">{base}</span>
        {ext && <span className="shrink-0">{ext}</span>}
      </span>
      {metaLabel && (
        <span
          aria-hidden="true"
          className={clsx(
            'ml-1.5 shrink-0 text-[11px] font-semibold leading-none tracking-[0.01em] tabular-nums',
            state === 'unread'
              ? 'text-emerald-200/85'
              : state === 'sending'
              ? 'text-emerald-200'
              : state === 'heard'
              ? 'text-tg-text-hint'
              : 'text-rose-300'
          )}
        >
          {metaLabel}
        </span>
      )}
    </span>
  );
});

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
  const [sheetView, setSheetView] = useState<'hold' | 'meeting'>('hold');
  const [chatMeetings, setChatMeetings] = useState<Record<string, ChatMeeting>>(() =>
    typeof window === 'undefined' ? {} : readChatMeetings()
  );
  const previewOpenedAtRef = useRef(0);
  const openPreview = useCallback((dialog: RealDialogItem) => {
    previewOpenedAtRef.current = Date.now();
    setSheetView('hold');
    setPreviewDialog(dialog);
  }, []);
  const closePreview = useCallback(() => {
    setPreviewDialog(null);
    setSheetView('hold');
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
  const [storiesExpanded, setStoriesExpanded] = useState(false);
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

  // Chat meetings live in the Calendar events store, so re-read whenever the Calendar tab writes.
  useEffect(() => {
    const reloadMeetings = () => setChatMeetings(readChatMeetings());
    reloadMeetings();
    window.addEventListener('tg-calendar-sync', reloadMeetings);
    window.addEventListener('storage', reloadMeetings);
    return () => {
      window.removeEventListener('tg-calendar-sync', reloadMeetings);
      window.removeEventListener('storage', reloadMeetings);
    };
  }, []);

  useEffect(() => {
    void syncMeetingReminders(readChatMeetings());
  }, []);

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

  const holdPreviewBubbles = useMemo(() => {
    const recent = previewMessages
      .filter((m) => !m.isService)
      .slice(-2)
      .map((m) => ({
        id: `m${m.id}`,
        out: m.out,
        text: m.text || getMediaPreviewLabel(m.media) || 'Message',
      }));
    if (recent.length > 0) return recent;
    if (!previewDialog) return [];
    return [
      {
        id: 'fallback',
        out: Boolean(previewDialog.lastMessageOut),
        text: previewDialog.lastMessage || 'No messages',
      },
    ];
  }, [previewMessages, previewDialog]);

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
    if (searchQuery.trim()) return;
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
  }, [hasMore, dialogs, searchQuery, appendDialogs, setLoadingMore, setHasMore]);

  useEffect(() => {
    if (searchQuery.trim()) return;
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
  }, [handleLoadMore, searchQuery]);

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
    personal: dialogs.filter((d) => d.peerType === 'user' && d.unreadCount > 0).length,
    groups:   dialogs.filter((d) => (d.peerType === 'chat' || Boolean(d.isMegagroup)) && d.unreadCount > 0).length,
    channels: dialogs.filter((d) => (d.peerType === 'channel' || Boolean(d.isBroadcast)) && d.unreadCount > 0).length,
    unread:   dialogs.filter((d) => d.unreadCount > 0).length,
  }), [dialogs]);

  const headerAvatars = useMemo(
    () => [...myStories, ...stories].slice(0, 3),
    [myStories, stories]
  );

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
      let key: string;
      let label: string;
      if (d.isPinned) {
        key = 'pinned';
        label = 'Pinned';
      } else {
        const when = new Date(d.lastMessageDate * 1000);
        const start = startOfDay(when);
        const diffDays = Math.round((todayStart - start) / dayMs);
        key = `day_${start}`;
        if (diffDays <= 0) label = 'Today';
        else if (diffDays === 1) label = 'Yesterday';
        else if (diffDays < 7) label = format(when, 'EEEE');
        else label = format(when, when.getFullYear() === nowYear ? 'MMM d' : 'MMM d, yyyy');
      }
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(d);
      else out.push({ key, label, items: [d] });
    }
    return out;
  }, [filtered, searchQuery]);

  // Single flat entry list so row components keep their identity while searching.
  const listEntries = useMemo(() => {
    type ListEntry =
      | { type: 'header'; key: string; label: string }
      | { type: 'row'; key: string; dialog: RealDialogItem; showDivider: boolean };
    if (searchQuery.trim()) {
      return filtered.map<ListEntry>((dialog, idx) => ({
        type: 'row',
        key: dialog.id,
        dialog,
        showDivider: idx < filtered.length - 1,
      }));
    }
    const out: ListEntry[] = [];
    for (const section of sections) {
      out.push({ type: 'header', key: `hdr_${section.key}`, label: section.label });
      section.items.forEach((dialog, idx) => {
        out.push({
          type: 'row',
          key: dialog.id,
          dialog,
          showDivider: idx < section.items.length - 1,
        });
      });
    }
    return out;
  }, [filtered, sections, searchQuery]);

  const renderDialogRow = (dialog: RealDialogItem, showDivider: boolean) => (
    <div key={dialog.id}>
      <DialogRow
        dialog={dialog}
        isSaved={Boolean(dialog.isSavedMessages || (myUserId && dialog.peerId === myUserId))}
        editMode={editMode}
        selected={selectedIds.includes(dialog.id)}
        onOpen={openDialogFromRow}
        onPrefetch={prefetchFromRow}
        onLongPress={longPressFromRow}
        onAction={handleRowAction}
        highlightColor={chatHighlights[dialog.id]}
        highlightBlur={chatHighlightBlur[dialog.id]}
        meeting={chatMeetings[dialog.id]}
      />
      {showDivider && <div className="ml-20 border-b border-tg-border/60" />}
    </div>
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

  const handleRowAction = useCallback(
    async (dialog: RealDialogItem, action: RowAction) => {
      const live = useDialogsStore.getState().dialogs.find((d) => d.id === dialog.id) ?? dialog;

      if (action === 'read') {
        const beforeUnread = live.unreadCount;
        const markRead = beforeUnread > 0;
        updateUnread(live.id, markRead ? 0 : 1);
        if (isMTProtoConfigured()) {
          try {
            if (markRead) {
              await markHistoryRead(live.id, live.topMessageId || 0, live.accessHash || '0');
            } else {
              await markDialogUnread(live.id, true, live.accessHash || '0');
            }
          } catch {
            updateUnread(live.id, beforeUnread);
            toast('Could not update read state', 'error');
            return;
          }
        }
        toast(markRead ? 'Marked as read' : 'Marked as unread');
        return;
      }

      if (action === 'pin') {
        const nextPinned = !live.isPinned;
        useDialogsStore.getState().updateDialogMeta(live.id, { isPinned: nextPinned });
        if (isMTProtoConfigured()) {
          try {
            await toggleDialogPin(live.id, nextPinned, live.accessHash || '0');
          } catch {
            useDialogsStore.getState().updateDialogMeta(live.id, { isPinned: !nextPinned });
            toast('Could not update pin', 'error');
            return;
          }
        }
        toast(nextPinned ? 'Pinned to top' : 'Unpinned');
        return;
      }

      if (action === 'mute') {
        const nextMuted = !live.isMuted;
        useDialogsStore.getState().updateDialogMeta(live.id, { isMuted: nextMuted });
        if (isMTProtoConfigured()) {
          await toggleMuteRealChat(String(live.peerId || live.id), nextMuted, live.accessHash).catch(() => {});
        }
        toast(nextMuted ? 'Chat muted' : 'Notifications on');
        return;
      }

      // delete — optimistic removal with an Undo toast that puts the dialog back
      const before = useDialogsStore.getState().dialogs;
      const idx = before.findIndex((d) => d.id === live.id);
      if (idx === -1) return;
      const removed = before[idx];
      const restore = () => {
        const current = useDialogsStore.getState().dialogs;
        if (current.some((d) => d.id === removed.id)) return;
        const next = [...current];
        next.splice(Math.min(idx, next.length), 0, removed);
        setDialogs(next);
      };
      setDialogs(before.filter((d) => d.id !== live.id));
      toast('Chat deleted', 'info', {
        actionLabel: 'Undo',
        durationMs: 3600,
        onAction: restore,
      });
      if (isMTProtoConfigured()) {
        clearRealHistory(live.id, live.accessHash || '0', true).catch(() => {
          restore();
          toast('Could not delete chat', 'error');
        });
      }
    },
    [setDialogs, updateUnread]
  );

  const handleSaveMeeting = useCallback(
    (dialog: RealDialogItem, draft: MeetingDraft) => {
      const existing = chatMeetings[dialog.id];
      const meeting: ChatMeeting = {
        chatId: dialog.id,
        chatTitle: dialog.title || 'Chat',
        date: draft.date,
        time: draft.time,
        durationMin: draft.durationMin,
        remindMin: draft.remindMin,
        note: draft.note.trim(),
      };
      const before = chatMeetings;
      setChatMeetings({ ...chatMeetings, [dialog.id]: meeting });
      closePreview();
      toast(`${existing ? 'Meeting updated' : 'Meeting set'} · ${meetingLongLabel(meeting)}`, 'success');
      void saveChatMeeting(meeting).then((outcome) => {
        if (outcome === 'lost') {
          setChatMeetings(before);
          toast('Could not save meeting', 'error');
          return;
        }
        void syncMeetingReminders(readChatMeetings());
      });
    },
    [chatMeetings, closePreview]
  );

  const handleRemoveMeeting = useCallback(
    (dialog: RealDialogItem) => {
      const prev = chatMeetings[dialog.id];
      if (!prev) return;
      setChatMeetings((cur) => {
        const next = { ...cur };
        delete next[dialog.id];
        return next;
      });
      toast('Meeting removed', 'info', {
        actionLabel: 'Undo',
        durationMs: 3600,
        onAction: () => {
          setChatMeetings((cur) => ({ ...cur, [dialog.id]: prev }));
          void saveChatMeeting(prev).then(() => void syncMeetingReminders(readChatMeetings()));
        },
      });
      void removeChatMeeting(dialog.id).then(() => void syncMeetingReminders(readChatMeetings()));
    },
    [chatMeetings]
  );

  return (
    <div className="flex flex-col h-full min-h-0 bg-tg-bg relative">
      {/* ── iOS-style Chats Header ── */}
      <div className="px-4 pt-3 pb-2 safe-top bg-tg-bg shrink-0">
        <div className="relative flex items-center justify-between mb-2.5 min-h-[36px]">
          {/* Left: Edit button */}
          <div className="flex items-center z-10">
            <button
              onClick={() => {
                setEditMode((v) => !v);
                setSelectedIds([]);
              }}
              className="-ml-2 min-h-11 px-2 text-[15px] font-normal text-tg-blue active:opacity-60 transition-opacity"
            >
              {editMode ? 'Done' : 'Edit'}
            </button>
          </div>

          {/* Center: Title (Perfect Absolute Center) */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-24">
            <button
              type="button"
              onClick={() => setStoriesExpanded((v) => !v)}
              className="pointer-events-auto flex items-center gap-2 px-2 py-1 rounded-full active:scale-95 transition-transform max-w-full truncate"
              aria-label="Toggle stories"
            >
              {!storiesExpanded && headerAvatars.length > 0 && (
                <div className="flex items-center -space-x-2 shrink-0">
                  {headerAvatars.map((d, idx) => (
                    <div key={`${d.id}-${idx}`} className="rounded-full ring-2 ring-tg-bg">
                      <Avatar
                        letters={d.letters || d.name[0]}
                        color={d.color.startsWith('linear') ? '#2563EB' : d.color}
                        size="xs"
                        peerType={d.peerType}
                        peerId={d.peerId}
                        accessHash={d.accessHash}
                        hasPhoto={d.hasPhoto}
                        photoId={d.photoId}
                      />
                    </div>
                  ))}
                </div>
              )}
              <h1 className="text-tg-text text-[18px] font-bold tracking-tight leading-none truncate">Chats</h1>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-tg-text-hint transition-transform duration-200 ${
                  storiesExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Right: Actions (Contacts, Add Story, New Chat) */}
          <div className="flex items-center gap-0.5 z-10">
            <button
              onClick={() => router.push('/contacts')}
              className="w-9 h-9 rounded-full flex items-center justify-center text-tg-text active:bg-tg-surface/60 active:scale-95 transition-all"
              aria-label="Contacts"
              title="Contacts"
            >
              <UsersRound className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={() => {
                setStoriesExpanded(true);
                setStoryComposerOpen(true);
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-tg-text active:bg-tg-surface/60 active:scale-95 transition-all"
              aria-label="Add story"
              title="Add Story"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="9" strokeDasharray="3.2 2.6" strokeLinecap="round" />
                <path d="M12 8.5v7M8.5 12h7" strokeLinecap="round" />
              </svg>
            </button>
            <button
              onClick={() => setNewChatOpen(true)}
              className="w-9 h-9 rounded-full bg-tg-blue flex items-center justify-center text-white active:opacity-80 active:scale-95 transition-all "
              aria-label="New Chat"
              title="New Chat"
            >
              <SquarePen className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── Always-visible search ── */}
        <div className="relative flex items-center mb-2.5">
          <div className="w-full h-9 rounded-full bg-tg-surface px-3.5 flex items-center gap-2 border border-tg-border/60">
            <Search className="w-4 h-4 text-tg-text-hint shrink-0" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  router.push('/search');
                }
              }}
              placeholder="Search"
              className="w-full bg-transparent text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-tg-text-hint hover:text-tg-text p-0.5"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* ── Expandable Stories drawer (toggled by tapping the header title) ── */}
        <div
          className={`overflow-hidden transition-all duration-300 ease-out ${
            storiesExpanded ? 'max-h-[190px] opacity-100 mb-2.5' : 'max-h-0 opacity-0'
          }`}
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

        {/* ── Folder Tabs Pill Bar ── */}
        <div className="bg-tg-bg-secondary border border-tg-border/40 rounded-full p-1 overflow-hidden">
          <div className="flex items-center justify-between gap-0.5 overflow-x-auto scrollbar-hide rounded-full">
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
                  className={`shrink-0 px-2.5 py-1.5 rounded-full text-[11.5px] flex items-center justify-center gap-1 transition-all ${
                    active
                      ? 'bg-tg-surface text-tg-text font-semibold '
                      : 'text-tg-text-secondary font-medium active:opacity-70'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.count > 0 && (
                    <span
                      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold leading-none tabular-nums transition-colors ${
                        active ? 'bg-tg-blue text-white' : 'bg-tg-surface text-tg-text-secondary'
                      }`}
                    >
                      {t.count > 99 ? '99+' : t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Dialog list ── */}
      <div
        onScroll={(e) => {
          closeActiveSwipeRow();
          if (storiesExpanded && !searchQuery.trim() && e.currentTarget.scrollTop > 12) {
            setStoriesExpanded(false);
          }
        }}
        onWheel={(e) => {
          if (storiesExpanded && !searchQuery.trim() && e.deltaY > 12) {
            setStoriesExpanded(false);
          }
        }}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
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
              {searchQuery.trim()
                ? `No chats found for “${searchQuery.trim()}”`
                : tab === 'all' ? 'No chats yet' : `No ${tab} yet`}
            </p>
          </div>
        )}
        {filtered.length > 0 && (
          <div>
            {listEntries.map((entry) =>
              entry.type === 'header' ? (
                <div key={entry.key} className="px-4 pt-3 pb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-text-hint">
                    {entry.label}
                  </span>
                </div>
              ) : (
                renderDialogRow(entry.dialog, entry.showDivider)
              )
            )}
          </div>
        )}

        {/* ── Infinite Scroll Sentinel / Load More ── */}
        {filtered.length > 0 && !searchQuery.trim() && (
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

      {editMode && selectedIds.length > 0 && (
        <div className="px-4 py-2.5 bg-tg-bg-secondary border-t border-tg-border flex items-center justify-around shrink-0">
          <button
            onClick={() => {
              selectedIds.forEach((sid) => updateUnread(sid, 0));
              setEditMode(false);
              setSelectedIds([]);
              toast('Marked as read', 'success');
            }}
            className="text-xs font-semibold text-tg-blue px-3 py-1.5 rounded-full active:bg-tg-surface"
          >
            Read ({selectedIds.length})
          </button>
          <button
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
            className="text-xs font-semibold text-tg-text px-3 py-1.5 rounded-full active:bg-tg-surface"
          >
            Mute
          </button>
          <button
            onClick={() => {
              setDialogs(dialogs.filter((d) => !selectedIds.includes(d.id)));
              setEditMode(false);
              setSelectedIds([]);
              toast('Removed from list', 'info');
            }}
            className="text-xs font-semibold text-rose-500 px-3 py-1.5 rounded-full active:bg-rose-500/10"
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

      {/* Hold context sheet — floating glass panel anchored low for one-hand reach */}
      {previewDialog && (
        <div
          onClick={() => {
            // Ignore the synthetic click produced when the long-press finger is released
            if (Date.now() - previewOpenedAtRef.current < 350) return;
            closePreview();
          }}
          style={{ paddingBottom: 'var(--keyboard-height, 0px)' }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[10px] flex items-end justify-center px-2.5 animate-fade-in transition-[padding-bottom] duration-250 ease-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              marginBottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)',
              maxHeight: 'min(86vh, calc(var(--app-height, 100dvh) - 20px))',
            }}
            className="w-full max-w-[420px] max-h-[86vh] overflow-y-auto scrollbar-hide rounded-[30px] p-2.5 pt-2 pb-3.5 bg-tg-bg-secondary/95 backdrop-blur-2xl border border-tg-border/50 shadow-[0_26px_60px_rgba(0,0,0,0.62)] animate-in fade-in slide-in-from-bottom-4 duration-300"
          >
            <div className="w-9 h-1 rounded-full bg-tg-text-hint/35 mx-auto mb-2.5" />

            {sheetView === 'meeting' ? (
              <MeetingPickerPanel
                key={`${previewDialog.id}-meeting`}
                chatTitle={previewDialog.title || 'Chat'}
                existing={chatMeetings[previewDialog.id] ?? null}
                onBack={() => setSheetView('hold')}
                onCancel={closePreview}
                onSave={(draft) => handleSaveMeeting(previewDialog, draft)}
              />
            ) : (
            <>
            <div className="flex items-center gap-3 mb-3">
              <Avatar
                chatId={previewDialog.id}
                src={previewDialog.avatarUrl}
                letters={previewDialog.avatarLetters}
                color={previewDialog.avatarColor}
                online={previewDialog.isOnline}
                size="md"
                peerType={previewDialog.peerType}
                peerId={previewDialog.peerId}
                accessHash={previewDialog.accessHash}
                hasPhoto={previewDialog.hasPhoto}
                photoId={previewDialog.photoId}
                dcId={previewDialog.dcId}
              />
              <div className="flex-1 min-w-0">
                <p className="text-tg-text text-[15.5px] font-bold truncate">{previewDialog.title}</p>
                <p className="text-tg-text-secondary text-[11.5px] mt-0.5 truncate capitalize">
                  {previewDialog.isOnline ? 'online' : previewDialog.peerType}
                </p>
              </div>
              <span className="text-[11px] text-tg-text-hint self-start pt-0.5 shrink-0">
                {formatDialogTime(previewDialog.lastMessageDate)}
              </span>
            </div>

            <div
              ref={previewScrollRef}
              className="flex flex-col gap-1.5 rounded-[18px] bg-tg-surface/70 border border-tg-border/60 px-3 pt-2.5 pb-3.5 mb-3 max-h-[128px] overflow-y-auto scrollbar-hide"
            >
              {previewLoading && previewMessages.length === 0 && (
                <div className="flex justify-center py-1">
                  <Spinner className="w-3.5 h-3.5" />
                </div>
              )}
              {holdPreviewBubbles.map((b) => (
                <div
                  key={b.id}
                  style={b.out ? { background: 'var(--tg-bubble, var(--tg-blue))' } : undefined}
                  className={clsx(
                    'max-w-[90%] rounded-[14px] px-2.5 py-[7px] text-[12.5px] leading-[1.45] break-words [overflow-wrap:anywhere] whitespace-pre-wrap',
                    b.out
                      ? 'self-end text-white rounded-br-[5px]'
                      : 'self-start bg-tg-bg-secondary border border-tg-border/80 text-tg-text rounded-bl-[5px]'
                  )}
                >
                  {b.text}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-5 gap-1.5 mb-3">
              <HoldActionTile
                label="Open"
                icon={ArrowUpRight}
                variant="primary"
                onClick={() => {
                  const target = previewDialog.id;
                  closePreview();
                  router.push(`/chat/${target}`);
                }}
              />
              <HoldActionTile
                label={previewDialog.unreadCount > 0 ? 'Mark read' : 'Unread'}
                icon={CheckCheck}
                variant={previewDialog.unreadCount > 0 ? 'on' : 'default'}
                onClick={() => {
                  const d = previewDialog;
                  closePreview();
                  void handleRowAction(d, 'read');
                }}
              />
              <HoldActionTile
                label={previewDialog.isPinned ? 'Unpin' : 'Pin'}
                icon={Pin}
                variant={previewDialog.isPinned ? 'on' : 'default'}
                onClick={() => {
                  const d = previewDialog;
                  closePreview();
                  void handleRowAction(d, 'pin');
                }}
              />
              <HoldActionTile
                label={previewDialog.isMuted ? 'Unmute' : 'Mute'}
                icon={previewDialog.isMuted ? Bell : BellOff}
                variant={previewDialog.isMuted ? 'on' : 'default'}
                onClick={() => {
                  const d = previewDialog;
                  closePreview();
                  void handleRowAction(d, 'mute');
                }}
              />
              <HoldActionTile
                label="Delete"
                icon={Trash2}
                variant="danger"
                onClick={() => {
                  const d = previewDialog;
                  closePreview();
                  void handleRowAction(d, 'delete');
                }}
              />
            </div>

            {chatMeetings[previewDialog.id] ? (
              <div className="flex items-stretch rounded-[24px] bg-tg-blue/10 border border-tg-blue/30 overflow-hidden mb-2.5">
                <button
                  type="button"
                  onClick={() => setSheetView('meeting')}
                  aria-label="Reschedule meeting"
                  className="flex-1 min-w-0 flex items-center gap-2.5 pl-3 pr-2.5 py-2.5 text-left active:opacity-80 transition-opacity"
                >
                  <span className="w-[30px] h-[30px] rounded-[10px] shrink-0 flex items-center justify-center bg-tg-blue text-white">
                    <CalendarDays className="w-[15px] h-[15px]" />
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[12.5px] font-bold text-tg-text truncate tabular-nums">
                      {meetingTitle(chatMeetings[previewDialog.id])}
                    </span>
                    <span className="text-[10.5px] font-medium text-tg-text-secondary truncate">
                      {chatMeetings[previewDialog.id].note ||
                        `${meetingRemindLabel(chatMeetings[previewDialog.id].remindMin)} · ${meetingDurationLabel(chatMeetings[previewDialog.id].durationMin)}`}
                    </span>
                  </span>
                  <Pencil className="w-3.5 h-3.5 text-tg-blue/70 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveMeeting(previewDialog)}
                  aria-label="Remove meeting"
                  className="w-10 shrink-0 flex items-center justify-center border-l border-tg-blue/20 text-tg-blue/70 active:bg-rose-500/15 active:text-rose-400 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSheetView('meeting')}
                className="w-full h-11 rounded-full px-4 flex items-center gap-2.5 bg-tg-blue/10 border border-tg-blue/30 text-tg-blue text-[13px] font-bold active:scale-[0.985] transition-transform mb-2.5"
              >
                <CalendarPlus className="w-[17px] h-[17px] shrink-0" />
                <span className="flex-1 text-left">Schedule meeting</span>
                <ChevronRight className="w-[15px] h-[15px] opacity-60 shrink-0" />
              </button>
            )}

            <div className="px-1 mb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-tg-text-secondary">Highlight</span>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDialogHighlight(previewDialog.id, 'theme');
                      closePreview();
                    }}
                    className={`w-5 h-5 rounded-full bg-gradient-to-br from-[#0A84FF] to-[#6366F1] text-white text-[8px] font-extrabold flex items-center justify-center border-2 transition-transform active:scale-90 ${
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
                      closePreview();
                    }}
                    className={`w-5 h-5 rounded-full border-2 transition-transform active:scale-90 ${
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
                        closePreview();
                      }}
                      className={`w-5 h-5 rounded-full border-2 transition-transform active:scale-90 ${
                        chatHighlights[previewDialog.id] === col ? 'border-tg-text scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: col }}
                      aria-label={`Highlight ${col}`}
                    />
                  ))}
                  <label
                    className="w-5 h-5 rounded-full border border-tg-border/40 cursor-pointer overflow-hidden flex items-center justify-center bg-gradient-to-tr from-rose-500 via-amber-400 to-sky-500 active:scale-90 transition-transform"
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
                    className="w-5 h-5 rounded-full bg-tg-surface border border-tg-border/30 cursor-pointer flex items-center justify-center active:scale-90 transition-transform"
                    title="Custom image"
                    aria-label="Custom image"
                  >
                    <ImageIcon className="w-3 h-3 text-tg-text-secondary" />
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
                        closePreview();
                      }}
                      className="w-5 h-5 rounded-full bg-tg-surface text-tg-text-secondary text-[10px] font-bold flex items-center justify-center"
                      aria-label="Clear highlight"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
              {(chatHighlights[previewDialog.id]?.startsWith('data:image') ||
                chatHighlights[previewDialog.id]?.startsWith('http')) && (
                <div className="mt-2 flex items-center gap-3">
                  <span className="text-[11px] text-tg-text-secondary shrink-0">Blur</span>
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
            </div>

            <button
              type="button"
              onClick={closePreview}
              className="w-full h-10 rounded-full bg-tg-surface/70 text-tg-text-secondary text-[13px] font-semibold active:bg-tg-surface transition-colors"
            >
              Cancel
            </button>
            </>
            )}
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

  const iconProps = 'inline-block w-3.5 h-3.5 text-tg-blue align-text-bottom mr-1 shrink-0';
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
    <span className={unreadCount > 0 ? 'text-tg-text font-medium' : 'text-tg-text-secondary'}>
      {text}
    </span>
  );
}

const SWIPE_OPEN_W = 152; // two 76px actions
const SWIPE_SNAP = 34; // drag distance that sticks the tray open
const SWIPE_ARM_EXTRA = 28; // pull past the tray to arm the full-swipe action
const SWIPE_HOLD_MS = 450;

// Only one dialog row may sit open at a time; the active row registers its closer here.
let activeSwipeCloser: (() => void) | null = null;
function closeActiveSwipeRow(except?: () => void) {
  if (!activeSwipeCloser || activeSwipeCloser === except) return;
  const closer = activeSwipeCloser;
  activeSwipeCloser = null;
  closer();
}

function MeetingPickerPanel({
  chatTitle,
  existing,
  onBack,
  onCancel,
  onSave,
}: {
  chatTitle: string;
  existing: ChatMeeting | null;
  onBack: () => void;
  onCancel: () => void;
  onSave: (draft: MeetingDraft) => void;
}) {
  const [draft, setDraft] = useState<MeetingDraft>(() =>
    existing
      ? {
          date: existing.date,
          time: existing.time,
          durationMin: existing.durationMin,
          remindMin: existing.remindMin,
          note: existing.note,
        }
      : defaultMeetingDraft()
  );
  const days = useMemo(() => meetingDayOptions(), []);
  const editing = Boolean(existing);
  const patch = (p: Partial<MeetingDraft>) => setDraft((d) => ({ ...d, ...p }));

  // The sheet shrinks when the keyboard opens, so pull the focused field back into view.
  useEffect(() => {
    const revealFocused = () => {
      window.setTimeout(() => {
        const el = document.activeElement as HTMLElement | null;
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
          el.scrollIntoView({ block: 'nearest' });
        }
      }, 120);
    };
    window.addEventListener('appKeyboardShow', revealFocused);
    return () => window.removeEventListener('appKeyboardShow', revealFocused);
  }, []);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 duration-200">
      <div className="flex items-center gap-2.5 mb-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to chat actions"
          className="w-8 h-8 rounded-full border border-tg-border bg-tg-surface/70 text-tg-text flex items-center justify-center shrink-0 active:scale-95 transition-transform"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-tg-text text-[15px] font-bold leading-tight">
            {editing ? 'Reschedule meeting' : 'Schedule meeting'}
          </p>
          <p className="text-tg-text-secondary text-[11px] font-medium mt-0.5 truncate">with {chatTitle}</p>
        </div>
      </div>

      <span className="block text-[9.5px] font-bold uppercase tracking-[0.1em] text-tg-text-hint mb-1.5">Date</span>
      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5 mb-3">
        {days.map((d) => {
          const active = d.iso === draft.date;
          return (
            <button
              key={d.iso}
              type="button"
              onClick={() => patch({ date: d.iso })}
              aria-pressed={active}
              className={clsx(
                'shrink-0 w-[50px] h-[58px] rounded-[20px] border flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95',
                active
                  ? 'bg-tg-blue border-transparent text-white shadow-lg'
                  : 'bg-tg-surface/70 border-tg-border text-tg-text-secondary'
              )}
            >
              <span className={clsx('text-[9.5px] font-bold uppercase tracking-wide', active ? 'text-white' : 'text-tg-text-hint')}>
                {d.label}
              </span>
              <span className={clsx('text-[17px] font-bold tabular-nums leading-none', active ? 'text-white' : 'text-tg-text')}>
                {d.dayNum}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-end gap-2.5 mb-2.5">
        <div className="shrink-0">
          <span className="block text-[9.5px] font-bold uppercase tracking-[0.1em] text-tg-text-hint mb-1.5">Time</span>
          <input
            type="time"
            value={draft.time}
            onChange={(e) => {
              if (/^\d{2}:\d{2}$/.test(e.target.value)) patch({ time: e.target.value });
            }}
            aria-label="Meeting time"
            className="h-[38px] w-[128px] rounded-full border border-tg-border bg-tg-surface/70 px-3 text-[13.5px] font-bold text-tg-text tabular-nums outline-none focus:border-tg-blue"
          />
        </div>
        <div className="flex-1 min-w-0">
          <span className="block text-[9.5px] font-bold uppercase tracking-[0.1em] text-tg-text-hint mb-1.5">Duration</span>
          <div className="flex gap-0.5 h-[38px] p-[3px] rounded-full bg-tg-surface/70 border border-tg-border">
            {MEETING_DURATIONS.map((v) => {
              const active = draft.durationMin === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => patch({ durationMin: v })}
                  aria-pressed={active}
                  className={clsx(
                    'flex-1 min-w-0 rounded-full text-[11px] font-bold whitespace-nowrap transition-all',
                    active
                      ? 'bg-tg-bg-secondary text-tg-text shadow-[inset_0_0_0_1px_var(--tg-blue)]'
                      : 'text-tg-text-secondary'
                  )}
                >
                  {v === 60 ? '1h' : `${v}m`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-tg-blue/10 border border-tg-blue/25 text-tg-blue text-[12px] font-bold mb-2.5 tabular-nums">
        <CalendarDays className="w-4 h-4 shrink-0" />
        <span className="truncate">{meetingSummary(draft)}</span>
      </div>

      <input
        type="text"
        value={draft.note}
        onChange={(e) => patch({ note: e.target.value })}
        maxLength={80}
        placeholder="Add a note (optional) — e.g. Review report"
        aria-label="Meeting note"
        className="w-full h-[38px] rounded-full border border-tg-border bg-tg-surface/70 px-3.5 text-[12.5px] font-medium text-tg-text placeholder:text-tg-text-hint outline-none focus:border-tg-blue mb-2.5"
      />

      <span className="block text-[9.5px] font-bold uppercase tracking-[0.1em] text-tg-text-hint mb-1.5">Reminder</span>
      <div className="flex gap-0.5 h-[38px] p-[3px] rounded-full bg-tg-surface/70 border border-tg-border mb-3">
        {MEETING_REMINDS.map((v) => {
          const active = draft.remindMin === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => patch({ remindMin: v })}
              aria-pressed={active}
              className={clsx(
                'flex-1 min-w-0 rounded-full text-[11px] font-bold whitespace-nowrap transition-all',
                active
                  ? 'bg-tg-bg-secondary text-tg-text shadow-[inset_0_0_0_1px_var(--tg-blue)]'
                  : 'text-tg-text-secondary'
              )}
            >
              {v === 0 ? 'None' : v === 60 ? '1 h' : `${v} min`}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 h-[42px] rounded-full bg-tg-surface/70 text-tg-text-secondary text-[13px] font-semibold active:bg-tg-surface transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave({ ...draft, note: draft.note.trim() })}
          className="flex-[1.4] h-[42px] rounded-full bg-tg-blue text-white text-[13px] font-bold flex items-center justify-center gap-1.5 shadow-lg active:scale-[0.98] transition-transform"
        >
          <Check className="w-4 h-4" strokeWidth={2.4} />
          {editing ? 'Update meeting' : 'Set meeting'}
        </button>
      </div>
    </div>
  );
}

function HoldActionTile({
  label,
  icon: Icon,
  variant = 'default',
  onClick,
}: {
  label: string;
  icon: ComponentType<{ className?: string }>;
  variant?: 'default' | 'primary' | 'on' | 'danger';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 min-w-0 active:scale-95 transition-transform"
    >
      <span
        className={clsx(
          'w-[50px] h-[50px] rounded-full flex items-center justify-center border transition-colors',
          variant === 'primary' && 'bg-tg-blue border-transparent text-white shadow-lg',
          variant === 'on' && 'bg-tg-blue/15 border-tg-blue/40 text-tg-blue',
          variant === 'danger' && 'bg-rose-500/15 border-rose-500/30 text-rose-400',
          variant === 'default' && 'bg-tg-surface/70 border-tg-border/60 text-tg-text-secondary'
        )}
      >
        <Icon className="w-5 h-5" />
      </span>
      <span
        className={clsx(
          'text-[10.5px] whitespace-nowrap',
          variant === 'primary'
            ? 'font-bold text-tg-text'
            : variant === 'on'
            ? 'font-semibold text-tg-blue'
            : variant === 'danger'
            ? 'font-semibold text-rose-400'
            : 'font-semibold text-tg-text-secondary'
        )}
      >
        {label}
      </span>
    </button>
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
  onAction,
  highlightColor,
  highlightBlur = 10,
  meeting = null,
}: {
  dialog: RealDialogItem;
  isSaved?: boolean;
  editMode?: boolean;
  selected?: boolean;
  onOpen: (dialog: RealDialogItem) => void;
  onPrefetch?: (dialog: RealDialogItem) => void;
  onLongPress: (dialog: RealDialogItem) => void;
  onAction: (dialog: RealDialogItem, action: RowAction) => void;
  highlightColor?: string;
  highlightBlur?: number;
  meeting?: ChatMeeting | null;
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
  const [offset, setOffset] = useState(0);
  const offsetRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [armSide, setArmSide] = useState<0 | 1 | -1>(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    base: number;
    axis: 'x' | 'y' | null;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const closeSwipe = useCallback(() => {
    dragRef.current = null;
    offsetRef.current = 0;
    setDragging(false);
    setOffset(0);
    setArmSide(0);
    if (activeSwipeCloser === closeSwipe) activeSwipeCloser = null;
  }, []);
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
      if (activeSwipeCloser === closeSwipe) activeSwipeCloser = null;
    };
  }, [closeSwipe]);
  const displayTitle = isSaved ? 'Saved Messages' : dialog.title;
  const lastMsgStr = typeof dialog.lastMessage === 'string' ? dialog.lastMessage : '';
  const docMedia = dialog.lastMessageMedia?.kind === 'document' ? dialog.lastMessageMedia : null;
  // Single-line previews clip early, so show the expand affordance for anything longer than a line.
  const hasExpandable = !docMedia && lastMsgStr.trim().length > 40;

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

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (editMode) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressClickRef.current = false;
    clearRowTimers();
    closeActiveSwipeRow(closeSwipe);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      base: offsetRef.current,
      axis: null,
    };
    // Defer prefetch so scrolling gestures don't trigger route chunks + history RPCs.
    prefetchTimerRef.current = setTimeout(() => onPrefetch?.(dialog), 250);
    timerRef.current = setTimeout(() => {
      if (!dragRef.current || dragRef.current.axis) return;
      closeSwipe();
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 260);
      onLongPress(dialog);
    }, SWIPE_HOLD_MS);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.axis) {
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        drag.axis = 'x';
        clearRowTimers();
        closeActiveSwipeRow(closeSwipe);
        activeSwipeCloser = closeSwipe;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
      } else if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        clearRowTimers();
        return;
      } else {
        return;
      }
    }
    if (drag.axis !== 'x') return;
    const raw = drag.base + dx;
    let x: number;
    if (raw > SWIPE_OPEN_W) x = SWIPE_OPEN_W + Math.min(12, (raw - SWIPE_OPEN_W) * 0.22);
    else if (raw < -SWIPE_OPEN_W) x = -SWIPE_OPEN_W - Math.min(12, (-raw - SWIPE_OPEN_W) * 0.22);
    else x = raw;
    offsetRef.current = x;
    setOffset(x);
    setArmSide(
      raw >= SWIPE_OPEN_W + SWIPE_ARM_EXTRA ? 1 : raw <= -(SWIPE_OPEN_W + SWIPE_ARM_EXTRA) ? -1 : 0
    );
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    clearRowTimers();
    if (drag.axis !== 'x') return;
    const raw = drag.base + (e.clientX - drag.startX);
    const x = offsetRef.current;
    setDragging(false);
    setArmSide(0);
    suppressClickRef.current = true;
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 260);
    if (raw > 0 && raw >= SWIPE_OPEN_W + SWIPE_ARM_EXTRA) {
      closeSwipe();
      onAction(dialog, 'read');
    } else if (raw < 0 && raw <= -(SWIPE_OPEN_W + SWIPE_ARM_EXTRA)) {
      closeSwipe();
      onAction(dialog, 'delete');
    } else if (x >= SWIPE_SNAP) {
      offsetRef.current = SWIPE_OPEN_W;
      setOffset(SWIPE_OPEN_W);
    } else if (x <= -SWIPE_SNAP) {
      offsetRef.current = -SWIPE_OPEN_W;
      setOffset(-SWIPE_OPEN_W);
    } else {
      closeSwipe();
    }
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (offsetRef.current !== 0) {
      closeSwipe();
      return;
    }
    onOpen(dialog);
  };

  const handleActionClick = (action: RowAction) => {
    closeSwipe();
    onAction(dialog, action);
  };

  return (
    <div
      ref={rowRef}
      data-dialog-row="true"
      data-no-swipe="true"
      style={{ ...highlightStyle, touchAction: 'pan-y' }}
      className="dialog-row relative overflow-hidden select-none"
    >
      {/* Leading tray — revealed by swiping right */}
      <div
        aria-hidden={offset <= 0}
        className={clsx(
          'absolute inset-y-0 left-0 z-0 flex items-stretch',
          offset > 0 ? 'pointer-events-auto' : 'pointer-events-none'
        )}
      >
        <button
          type="button"
          tabIndex={offset > 0 ? 0 : -1}
          onClick={() => handleActionClick('read')}
          aria-label={dialog.unreadCount > 0 ? 'Mark as read' : 'Mark as unread'}
          className={clsx(
            'w-[76px] flex flex-col items-center justify-center gap-1 text-white transition-[filter,box-shadow]',
            armSide === 1 && 'brightness-125 shadow-[inset_0_0_0_2px_rgba(255,255,255,0.35)]'
          )}
          style={{ backgroundColor: '#0D9488' }}
        >
          {dialog.unreadCount > 0 ? (
            <CheckCheck className="w-[19px] h-[19px]" />
          ) : (
            <MessageCircle className="w-[19px] h-[19px]" />
          )}
          <span className="text-[10.5px] font-bold leading-none">{dialog.unreadCount > 0 ? 'Read' : 'Unread'}</span>
        </button>
        <button
          type="button"
          tabIndex={offset > 0 ? 0 : -1}
          onClick={() => handleActionClick('pin')}
          aria-label={dialog.isPinned ? 'Unpin chat' : 'Pin chat to top'}
          className="w-[76px] flex flex-col items-center justify-center gap-1 text-white active:brightness-110 transition-[filter]"
          style={{ backgroundColor: '#4F46E5' }}
        >
          <Pin className="w-[19px] h-[19px]" />
          <span className="text-[10.5px] font-bold leading-none">{dialog.isPinned ? 'Unpin' : 'Pin'}</span>
        </button>
      </div>

      {/* Trailing tray — revealed by swiping left */}
      <div
        aria-hidden={offset >= 0}
        className={clsx(
          'absolute inset-y-0 right-0 z-0 flex items-stretch',
          offset < 0 ? 'pointer-events-auto' : 'pointer-events-none'
        )}
      >
        <button
          type="button"
          tabIndex={offset < 0 ? 0 : -1}
          onClick={() => handleActionClick('mute')}
          aria-label={dialog.isMuted ? 'Unmute notifications' : 'Mute notifications'}
          className="w-[76px] flex flex-col items-center justify-center gap-1 text-white active:brightness-110 transition-[filter]"
          style={{ backgroundColor: '#B45309' }}
        >
          {dialog.isMuted ? <Bell className="w-[19px] h-[19px]" /> : <BellOff className="w-[19px] h-[19px]" />}
          <span className="text-[10.5px] font-bold leading-none">{dialog.isMuted ? 'Unmute' : 'Mute'}</span>
        </button>
        <button
          type="button"
          tabIndex={offset < 0 ? 0 : -1}
          onClick={() => handleActionClick('delete')}
          aria-label="Delete chat"
          className={clsx(
            'w-[76px] flex flex-col items-center justify-center gap-1 text-white transition-[filter,box-shadow]',
            armSide === -1 && 'brightness-125 shadow-[inset_0_0_0_2px_rgba(255,255,255,0.35)]'
          )}
          style={{ backgroundColor: '#E11D48' }}
        >
          <Trash2 className="w-[19px] h-[19px]" />
          <span className="text-[10.5px] font-bold leading-none">Delete</span>
        </button>
      </div>

      {/* Front — slides over the trays */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(dialog);
          }
        }}
        onMouseEnter={() => onPrefetch?.(dialog)}
        onContextMenu={(e) => {
          e.preventDefault();
          if (editMode) return;
          closeActiveSwipeRow();
          onLongPress(dialog);
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className={clsx(
          'relative z-[2] w-full flex items-start gap-3 px-4 py-2 bg-tg-bg active:bg-tg-surface text-left cursor-pointer select-none',
          isColorHighlight && 'dialog-row-hl',
          isImageHighlight && 'dialog-row-hl-img'
        )}
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragging ? 'none' : 'transform 280ms cubic-bezier(0.22, 0.9, 0.28, 1)',
          willChange: dragging || offset !== 0 ? 'transform' : undefined,
        }}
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
          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors mt-2 ${
            selected ? 'bg-tg-blue border-tg-blue text-white' : 'border-tg-text-hint'
          }`}
        >
          {selected && <Check className="w-3 h-3" />}
        </div>
      )}

      <div className="shrink-0 mt-0.5">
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
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-tg-text font-semibold truncate text-[15px] leading-normal py-0.5">{displayTitle}</span>
            {dialog.isMuted && (
              <VolumeX className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {dialog.lastMessageOut && (
              dialog.lastMessageRead ? (
                <TelegramTicks variant="double" className="w-4 h-3 text-tg-green shrink-0" />
              ) : (
                <TelegramTicks variant="single" className="w-3.5 h-3 text-tg-text-hint shrink-0" />
              )
            )}
            <span suppressHydrationWarning className="text-tg-text-hint text-xs">{time}</span>
          </div>
        </div>

        {dialog.isForum && (
          <div className="flex items-center gap-1.5 overflow-hidden mb-1">
            {(forumTopics.length > 0 ? forumTopics : ['General']).map((title, idx) => (
              <span
                key={`${title}-${idx}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tg-surface/90 border border-tg-border/20 text-[11px] font-medium text-tg-text-secondary shrink-0"
              >
                <span className="text-tg-blue font-bold">#</span> {title}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-end justify-between gap-1.5">
          <div
            className={clsx(
              'text-[13.5px] flex-1 text-left break-words [overflow-wrap:anywhere] transition-all',
              dialog.unreadCount > 0 && !dialog.isMuted ? 'text-tg-text/90' : 'text-tg-text-secondary',
              isExpanded && !docMedia
                ? 'line-clamp-none whitespace-pre-line leading-relaxed py-0.5'
                : docMedia || dialog.lastMessageMedia?.kind === 'voice'
                ? 'flex items-center min-h-7 min-w-0'
                : 'line-clamp-1 leading-[1.45]'
            )}
          >
            {docMedia ? (
              <DocumentPreviewChip
                fileName={docMedia.fileName}
                size={docMedia.size}
                state={
                  docMedia.uploadError
                    ? 'failed'
                    : docMedia.pending
                    ? 'sending'
                    : dialog.unreadCount > 0
                    ? 'unread'
                    : 'heard'
                }
                progress={docMedia.uploadProgress}
              />
            ) : dialog.lastMessageMedia?.kind === 'voice' ? (
              <VoicePreviewChip
                duration={dialog.lastMessageMedia.duration}
                heard={dialog.unreadCount === 0}
                sending={Boolean(dialog.lastMessageMedia.pending)}
              />
            ) : (
              <>
                <DialogMediaBadge media={dialog.lastMessageMedia} lastMessage={dialog.lastMessage} inView={inView} />
                {renderDialogLastMessage(dialog.lastMessage, dialog.unreadCount)}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pb-0.5 ml-1">
            {meeting && (
              <span className="inline-flex items-center gap-1 h-[19px] px-1.5 rounded-full bg-tg-blue/15 border border-tg-blue/30 text-tg-blue text-[9.5px] font-bold whitespace-nowrap max-w-[118px] overflow-hidden">
                <CalendarDays className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate tabular-nums">{meetingShortLabel(meeting)}</span>
              </span>
            )}
            {dialog.unreadCount > 0 ? (
              <Badge count={dialog.unreadCount} muted={dialog.isMuted} />
            ) : dialog.isPinned ? (
              <Pin className="w-3.5 h-3.5 text-tg-text-hint rotate-45" />
            ) : null}

            {hasExpandable && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsExpanded((v) => !v);
                }}
                className="w-5 h-5 rounded-full flex items-center justify-center text-tg-text-hint/70 hover:text-tg-text active:scale-90 transition-all shrink-0"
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
      </div>
    </div>
  );
});
