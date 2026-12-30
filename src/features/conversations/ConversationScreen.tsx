'use client';
import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowDown, Bell, BellOff, Copy, Forward, Loader2, Pin, Share2, Trash2, User, X, Bot } from 'lucide-react';
import { Avatar }        from '@/components/ui/Avatar';
import { BubbleGroup }   from '@/components/ui/bubble';
import { BottomSheet }   from '@/components/ui/BottomSheet';
import { savePdfBytes, useBooksStore } from '@/store/books.store';
import { parsePdfBook } from '@/services/pdfParser';
import { downloadMediaUrl } from '@/services/telegram.real';
import { toast }         from '@/components/ui/Toast';
import { MediaViewer }   from '@/features/media/MediaViewer';
import { LocationPreviewModal, type LocationPreviewData } from '@/components/ui/LocationPreviewModal';
import { MessageSkeletonList } from '@/components/ui/Skeleton';
import { ChatWallpaperLayer } from '@/components/ui/ChatWallpaperLayer';
import { MessageBubble } from './MessageBubble';
import { MessageInput }  from './MessageInput';
import { ForumTopicsSheet, type ForumTopicItem } from './ForumTopicsSheet';
import { ForumTopicsView } from './ForumTopicsView';
import { useAuthStore } from '@/store/auth.store';
import { useDialogsStore, getAvatarColor, getInitials, type DialogMediaMeta } from '@/store/dialogs.store';
import { useUIStore }    from '@/store/ui.store';
import { usePersonaStore } from '@/store/persona.store';
import { getPersonaConfig } from '@/services/aiCall/personas';
import { cfChat, type ChatMessage } from '@/services/cloudflare';
import type { AIPersona } from '@/services/aiCall/types';
import { unlockAudioPlayback } from '@/services/aiCall/sharedAudio';
import {
  clearRealHistory,
  deleteRealMessages,
  editRealMessage,
  extractSentMessageId,
  fetchChatPermissions,
  fetchPeerReadOutboxMaxId,
  fetchPinnedMessage,
  fetchRealHistory,
  forwardRealMessages,
  isMTProtoConfigured,
  markHistoryRead,
  parseMedia,
  pinRealMessage,
  sendRealContact,
  sendRealGeo,
  sendRealPoll,
  sendRealReaction,
  sendRealSticker,
  sendRealTextMessage,
  sendTyping,
  searchPeerMessages,
  toUint8Array,
  toggleMuteRealChat,
  uploadAndSendMedia,
  type MediaAttachment,
  type RawMedia,
  type RealContactItem,
  type RealMessageItem,
  type StickerItem,
} from '@/services/telegram.real';
import type { ChatPermissions } from '@/store/dialogs.store';
import { onMTProtoUpdate } from '@/core/telegram/mtproto.client';
import { getDraft, saveDraft, getCachedMessages, setCachedMessages, conversationMessagesCache } from '@/core/storage/messages';
export { getCachedMessages, setCachedMessages, conversationMessagesCache };
import { format, isToday, isYesterday } from 'date-fns';

type Msg = RealMessageItem;

function dateSeparator(date?: number): string {
  if (!date || isNaN(date) || typeof date !== 'number' || date <= 0) {
    return 'Today';
  }
  try {
    const d = new Date(date * 1000);
    if (isNaN(d.getTime())) return 'Today';
    if (isToday(d)) return 'Today';
    if (isYesterday(d)) return 'Yesterday';
    return format(d, 'MMMM d, yyyy');
  } catch {
    return 'Today';
  }
}

function mergeAlbumMessages(msgs: Msg[]): Msg[] {  if (!Array.isArray(msgs) || msgs.length === 0) return [];
  const result: Msg[] = [];
  for (const raw of msgs) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'number') continue;
    const m = { ...raw };
    const prev = result.at(-1);
    if (
      m.groupedId &&
      prev &&
      prev.groupedId === m.groupedId &&
      prev.out === m.out &&
      m.media &&
      (m.media.kind === 'photo' || m.media.kind === 'video') &&
      (prev.albumMedia?.length || (prev.media && (prev.media.kind === 'photo' || prev.media.kind === 'video')))
    ) {
      const existingItems = prev.albumMedia ? [...prev.albumMedia] : (prev.media ? [{ id: prev.id, media: prev.media }] : []);
      if (!existingItems.some((item) => item.id === m.id)) {
        prev.albumMedia = [...existingItems, { id: m.id, media: m.media }];
      }
      if (!prev.text && m.text) prev.text = m.text;
      if (!prev.entities && m.entities) prev.entities = m.entities;
      if (!prev.reactions && m.reactions) prev.reactions = m.reactions;
      prev.status = m.status;
    } else {
      result.push(m);
    }
  }
  return result;
}

function groupByDateAndSender(msgs: Msg[]) {
  if (!Array.isArray(msgs) || msgs.length === 0) return [];
  const merged = mergeAlbumMessages(msgs);
  const dateGroups: { label: string; runs: { out: boolean; senderId?: number; messages: Msg[] }[] }[] = [];
  let currentLabel = '';
  for (const m of merged) {
    if (!m || typeof m !== 'object') continue;
    const label = dateSeparator(m.date);
    if (label !== currentLabel) {
      currentLabel = label;
      dateGroups.push({ label, runs: [] });
    }
    const currentGroup = dateGroups.at(-1);
    if (!currentGroup) continue;
    const runs = currentGroup.runs;
    const lastRun = runs.at(-1);
    if (lastRun && lastRun.out === m.out && (m.out || lastRun.senderId === m.sender?.peerId)) {
      lastRun.messages.push(m);
    } else {
      runs.push({ out: Boolean(m.out), senderId: m.sender?.peerId, messages: [m] });
    }
  }
  return dateGroups;
}

// Map raw messages.search output into bubbles so in-chat search can reach server history
function mapSearchResults(res: unknown, chatId: string): Msg[] {
  const r = res as {
    messages?: any[];
    users?: any[];
    chats?: any[];
  } | null;
  const users = new Map((r?.users ?? []).map((u: any) => [String(u.id), u]));
  const chats = new Map((r?.chats ?? []).map((c: any) => [String(c.id), c]));
  return (r?.messages ?? [])
    .filter((m) => m && m._ !== 'messageEmpty' && Number(m.id))
    .map((m) => {
      const media = parseMedia(m.media, m.id, chatId, '0');
      const isOut = Boolean(m.out);
      let sender: Msg['sender'];
      if (m.from_id?.user_id !== undefined) {
        const uid = String(m.from_id.user_id);
        const u = users.get(uid);
        const name = u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : `User ${uid}`;
        sender = {
          name,
          letters: getInitials(name) || 'U',
          color: getAvatarColor(Number(uid) || 0),
          peerType: 'user',
          peerId: Number(uid) || 0,
        };
      } else if (m.from_id?.channel_id !== undefined || m.from_id?.chat_id !== undefined) {
        const cid = String(m.from_id.channel_id ?? m.from_id.chat_id);
        const c = chats.get(cid);
        const name = c?.title || `Chat ${cid}`;
        sender = {
          name,
          letters: getInitials(name) || 'C',
          color: getAvatarColor(Number(cid) || 0),
          peerType: 'chat',
          peerId: Number(cid) || 0,
        };
      }
      return {
        id: Number(m.id),
        text: m.message || (media ? '' : 'Message'),
        out: isOut,
        date: Number(m.date) || 0,
        status: 'read',
        media,
        replyTo: m.reply_to?.reply_to_msg_id,
        ...(sender ? { sender } : {}),
      } as Msg;
    })
    .reverse();
}

const HIDDEN_MSGS_PREFIX = 'tg-hidden-msgs-v1:';

function loadHiddenMsgIds(chatId: string): Set<number> {
  try {
    const raw = localStorage.getItem(HIDDEN_MSGS_PREFIX + chatId);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(arr) ? arr.filter((n): n is number => typeof n === 'number') : []
    );
  } catch {
    return new Set();
  }
}

function persistHiddenMsgIds(chatId: string, ids: Set<number>) {
  try {
    if (ids.size === 0) localStorage.removeItem(HIDDEN_MSGS_PREFIX + chatId);
    else localStorage.setItem(HIDDEN_MSGS_PREFIX + chatId, JSON.stringify([...ids]));
  } catch {}
}

// Swap an optimistic bubble for the server message id; drop the optimistic one if the
// poll already merged the real message.
function replaceTempMessage(prev: Msg[], tempId: number, serverId: number): Msg[] {
  if (prev.some((m) => m.id === serverId)) return prev.filter((m) => m.id !== tempId);
  return prev.map((m) =>
    m.id === tempId
      ? {
          ...m,
          id: serverId,
          status: 'sent' as const,
          media: m.media ? { ...m.media, uploadProgress: undefined, uploadError: undefined } : m.media,
        }
      : m
  );
}

function settledMessages(list: Msg[]): Msg[] {
  return list.filter((m) => m.status !== 'sending' && m.status !== 'failed');
}

function describeTypingAction(action?: { _?: string }): string | null {
  switch (action?._) {
    case 'sendMessageCancelAction':
      return null;
    case 'sendMessageRecordAudioAction':
      return 'recording voice';
    case 'sendMessageUploadAudioAction':
      return 'sending audio';
    case 'sendMessageRecordVideoAction':
      return 'recording video';
    case 'sendMessageUploadVideoAction':
      return 'sending video';
    case 'sendMessageUploadPhotoAction':
      return 'sending photo';
    case 'sendMessageUploadDocumentAction':
      return 'sending file';
    case 'sendMessageRecordRoundAction':
    case 'sendMessageUploadRoundAction':
      return 'recording video message';
    case 'sendMessageChooseStickerAction':
      return 'choosing a sticker';
    case 'sendMessageGeoLocationAction':
      return 'choosing location';
    case 'sendMessageGamePlayAction':
      return 'playing a game';
    case 'sendMessageTypingAction':
    default:
      return 'typing';
  }
}


function probeAudioDuration(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    const audio = new Audio();
    const finish = (value?: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      audio.removeAttribute('src');
      resolve(value);
    };
    timer = window.setTimeout(() => finish(undefined), 1500);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () =>
      finish(Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : undefined);
    audio.onerror = () => finish(undefined);
    audio.src = url;
  });
}

/** Reads local image dimensions before the optimistic bubble renders so skeleton and photo share one size. */
function probeImageDimensions(url: string): Promise<{ width: number; height: number } | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    const img = new Image();
    const finish = (value?: { width: number; height: number }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    timer = window.setTimeout(() => finish(undefined), 2500);
    img.onload = () =>
      finish(img.naturalWidth > 0 && img.naturalHeight > 0 ? { width: img.naturalWidth, height: img.naturalHeight } : undefined);
    img.onerror = () => finish(undefined);
    img.src = url;
  });
}

function probeVideoMeta(url: string): Promise<{ width: number; height: number; duration: number } | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    const video = document.createElement('video');
    const finish = (value?: { width: number; height: number; duration: number }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute('src');
      resolve(value);
    };
    timer = window.setTimeout(() => finish(undefined), 3000);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () =>
      finish({
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        duration: Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration) : 0,
      });
    video.onerror = () => finish(undefined);
    video.src = url;
  });
}

export default function ConversationScreen() {
  const { id } = useParams<{ id: string }>();
  const router  = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const myUserId = useAuthStore((s) => s.userId);
  const { dialogs, updateUnread, updateLastMessage } = useDialogsStore();
  const { setActiveCall, startAiCall, setAiPersona, chatWallpaper, chatWallpaperImage, chatWallpaperDim, chatWallpaperBlur } = useUIStore();
  const { customs: customPersonas } = usePersonaStore();

  const chatMeta = useMemo(() => {
    const isAi = id?.startsWith('ai_');
    if (isAi) {
      const pId = id.replace('ai_', '');
      const persona = getPersonaConfig(pId as AIPersona) || customPersonas.find((c) => c.id === pId);
      const title = persona?.name || 'AI Assistant';
      return {
        id,
        title,
        avatarLetters: persona?.gradient?.initial || persona?.name?.[0] || 'AI',
        avatarColor: persona?.gradient?.from || '#0A84FF',
        isOnline: true,
        isMuted: false,
        peerType: 'user' as const,
        peerId: -1,
        accessHash: '0',
        readOutboxMaxId: 0,
        hasPhoto: Boolean(persona?.avatar || (persona as any)?.avatarImage),
        avatarUrl: persona?.avatar || (persona as any)?.avatarImage,
        isSavedMessages: false,
        isAiChat: true,
        aiPersonaId: pId,
      };
    }

    const found = dialogs.find((d) => d.id === id);
    if (found) {
      const isSaved = Boolean(found.isSavedMessages || (myUserId && found.peerId === myUserId));
      return isSaved
        ? { ...found, title: 'Saved Messages', isOnline: false, isSavedMessages: true }
        : found;
    }
    const rawNum = parseInt((id || '').split('_')[1] || '0', 10);
    const isSaved = Boolean(myUserId && rawNum === myUserId && id?.startsWith('u_'));
    return {
      id: id || 'u_0',
      title: isSaved ? 'Saved Messages' : `Chat ${id}`,
      avatarLetters: isSaved ? 'SM' : getInitials(`Chat ${id}`),
      avatarColor: isSaved ? '#2AABEE' : getAvatarColor(rawNum),
      isOnline: false,
      isMuted: false,
      peerType: 'user' as const,
      peerId: rawNum,
      accessHash: '0',
      readOutboxMaxId: 0,
      hasPhoto: false,
      photoId: undefined,
      isSavedMessages: isSaved,
    };
  }, [dialogs, id, myUserId, customPersonas]);

  const [messages, setMessages] = useState<Msg[]>(() => (id ? settledMessages(getCachedMessages(id)) : []));
  const messagesRef = useRef<Msg[]>(messages);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  const initialScrolledRef = useRef(false);
  const stickToBottomRef = useRef(true);

  const prevChatIdRef = useRef(id);
  if (prevChatIdRef.current !== id) {
    prevChatIdRef.current = id;
    initialScrolledRef.current = false;
    stickToBottomRef.current = true;
  }

  useEffect(() => {
    if (id && messages.length > 0) {
      const cacheable = settledMessages(messages);
      if (cacheable.length > 0) setCachedMessages(id, cacheable);
    }
  }, [id, messages]);
  const [loading, setLoading] = useState(() => Boolean(id && getCachedMessages(id).length === 0));

  // Adjust-on-prop-change: reset the message list during render when the chat changes,
  // so the previous chat's messages never paint or get cached under the new chat id.
  const [messagesChatId, setMessagesChatId] = useState(id);
  if (messagesChatId !== id) {
    setMessagesChatId(id);
    const cached = id ? settledMessages(getCachedMessages(id)) : [];
    setMessages(cached);
    setLoading(Boolean(id && cached.length === 0));
  }
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [initialDraft, setInitialDraft] = useState('');
  const [pinnedMsg, setPinnedMsg] = useState<Msg | null>(null);
  const [partnerAction, setPartnerAction] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [replyTo,  setReplyTo]  = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [activeTopic, setActiveTopic] = useState<ForumTopicItem | null>(null);
  const [topicMsgIds, setTopicMsgIds] = useState<Set<number> | null>(null);
  const [topicMessages, setTopicMessages] = useState<any[] | null>(null);
  const [forwardMsgIds, setForwardMsgIds] = useState<number[] | null>(null);
  const [deleteTargetIds, setDeleteTargetIds] = useState<number[] | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [mediaViewer, setMediaViewer] = useState<{
    src: string;
    type: 'image' | 'video';
    senderName?: string;
    date?: number;
    caption?: string;
    onForward?: () => void;
    onReply?: () => void;
    onDelete?: () => void;
    isOut?: boolean;
  } | null>(null);
  const [locationPreview, setLocationPreview] = useState<LocationPreviewData | null>(null);
  const [searchOpen, setSearchOpen] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('search') === '1'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteSearch, setRemoteSearch] = useState<{ q: string; msgs: Msg[] } | null>(null);
  const [isSearchPending, setIsSearchPending] = useState(false);
  const searchActiveRef = useRef(false);
  searchActiveRef.current = Boolean(searchQuery.trim());
  const [menuOpen, setMenuOpen] = useState(false);
  const [muted, setMuted] = useState(chatMeta.isMuted);
  const handleToggleMute = async () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    useDialogsStore.getState().updateDialogMeta(chatMeta.id, { isMuted: nextMuted });
    if (isMTProtoConfigured()) {
      await toggleMuteRealChat(String(chatMeta.peerId || chatMeta.id), nextMuted, chatMeta.accessHash).catch(() => {});
    }
  };
  const [chatPermissions, setChatPermissions] = useState<ChatPermissions | null>(
    () => ('permissions' in chatMeta ? chatMeta.permissions ?? null : null)
  );
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const accessHash = chatMeta.accessHash ?? '0';
  // Keep accessHash stable in a ref so the load effect only re-runs when id changes
  const accessHashRef = useRef(accessHash);

  useEffect(() => {
    if (!activeTopic || !chatMeta?.peerId) {
      setTopicMsgIds(null);
      setTopicMessages(null);
      return;
    }
    let cancelled = false;
    import('@/services/channels.service').then(({ ChannelsService }) =>
      import('@/core/telegram/mtproto.client').then(({ call: mtprotoCall }) => {
        const svc = new ChannelsService({ call: mtprotoCall } as any);
        return svc.getTopicReplies(chatMeta.peerId, accessHash, activeTopic.id, 0, 100);
      })
    )
      .then((res: any) => {
        if (cancelled) return;
        const rawMsgs: any[] = res?.messages ?? [];
        const ids = new Set<number>(
          rawMsgs.map((m: any) => Number(m.id)).filter(Boolean)
        );
        ids.add(activeTopic.id);
        setTopicMsgIds(ids);

        const userMap = new Map<string, any>();
        for (const u of res?.users ?? []) {
          if (u?.id) userMap.set(String(u.id), u);
        }
        const normalized = rawMsgs
          .filter((m: any) => m && m._ !== 'messageEmpty')
          .map((m: any) => {
            const uid = m.from_id?.user_id ? String(m.from_id.user_id) : '';
            const u = uid ? userMap.get(uid) : undefined;
            const senderName = u
              ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || 'Member'
              : undefined;
            const mediaLabel = m.media
              ? m.media._ === 'messageMediaPhoto'
                ? '[Photo]'
                : m.media._ === 'messageMediaDocument'
                ? '[Media]'
                : '[Attachment]'
              : '';
            return {
              id: Number(m.id),
              text: String(m.message || mediaLabel),
              date: Number(m.date || 0),
              out: Boolean(m.out),
              sender: senderName ? { id: Number(uid), name: senderName } : undefined,
            };
          })
          .sort((a, b) => a.date - b.date);
        setTopicMessages(normalized);
      })
      .catch(() => {
        if (!cancelled) {
          setTopicMsgIds(null);
          setTopicMessages(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTopic, chatMeta?.peerId, accessHash]);
  accessHashRef.current = accessHash;
  const hiddenIdsRef = useRef<Set<number>>(new Set());
  const retryHandlersRef = useRef<Map<number, () => Promise<void>>>(new Map());
  const hideMessages = useCallback((chatId: string, ids: number[]) => {
    const set = hiddenIdsRef.current;
    ids.forEach((msgId) => set.add(msgId));
    persistHiddenMsgIds(chatId, set);
  }, []);
  const registerSentInTopic = useCallback((sentId?: number) => {
    if (!sentId || !activeTopic) return;
    setTopicMsgIds((prev) => {
      const next = new Set(prev ?? []);
      next.add(activeTopic.id);
      next.add(sentId);
      return next;
    });
  }, [activeTopic]);
  const loadingOlderRef = useRef(false);
  const hasMoreOlderRef = useRef(true);
  const anchorRef = useRef<{ id: number; top: number } | null>(null);
  const PAGE_SIZE = 30;

  // Load / refresh permissions for group and channel chats
  useEffect(() => {
    if (!id || !isMTProtoConfigured()) return;
    let cancelled = false;

    // Seed immediately from dialog meta if available (avoids flicker)
    const metaPerms = 'permissions' in chatMeta ? chatMeta.permissions : undefined;
    if (metaPerms) {
      setChatPermissions(metaPerms);
    }
    // Then fetch fresh from API (groups / channels only)
    if (id.startsWith('c_') || id.startsWith('g_')) {
      fetchChatPermissions(id, accessHashRef.current).then((p) => {
        if (!cancelled && p) setChatPermissions(p);
      }).catch(() => {});
    } else {
      // DMs are always fully open
      setChatPermissions({
        isBroadcast: false, isMegagroup: false, isCreator: false, isAdmin: false, isLeft: false,
        canSendMessages: true, canSendMedia: true, canSendStickers: true, canSendPolls: true,
        canPinMessages: false, canChangeInfo: false, canInviteUsers: false,
      });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'instant') => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    initialScrolledRef.current = true;
    if (behavior === 'smooth') el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    else el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    const handleKeyboard = () => {
      if (searchActiveRef.current) return;
      // Mobile keyboards resize the viewport asynchronously; pin twice, no animation.
      setTimeout(() => scrollToBottom('instant'), 50);
      setTimeout(() => scrollToBottom('instant'), 230);
    };
    window.addEventListener('appKeyboardShow', handleKeyboard);
    return () => {
      window.removeEventListener('appKeyboardShow', handleKeyboard);
    };
  }, [scrollToBottom]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getDraft(id).then((d) => {
      if (!cancelled) setInitialDraft(d);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;

    if (id.startsWith('ai_')) {
      const cached = settledMessages(getCachedMessages(id));
      if (cached.length > 0) {
        setMessages(cached);
      } else {
        const pId = id.replace('ai_', '');
        const persona = getPersonaConfig(pId as AIPersona) || customPersonas.find((c) => c.id === pId);
        if (persona?.greeting) {
          const welcomeMsg: Msg = {
            id: Date.now(),
            text: persona.greeting,
            out: false,
            date: Date.now() / 1000,
            status: 'sent',
            sender: {
              peerId: 0,
              name: persona?.name || chatMeta.title,
              letters: persona?.gradient?.initial || chatMeta.avatarLetters,
              color: persona?.gradient?.from || chatMeta.avatarColor,
              peerType: 'user',
            },
          };
          setMessages([welcomeMsg]);
          setCachedMessages(id, [welcomeMsg]);
        } else {
          setMessages([]);
        }
      }
      setLoading(false);
      return;
    }

    if (!isMTProtoConfigured()) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    hiddenIdsRef.current = loadHiddenMsgIds(id);

    // Fast memory + localStorage cache (stale-while-revalidate): display immediately if already loaded
    const cached = settledMessages(getCachedMessages(id)).filter((m) => !hiddenIdsRef.current.has(m.id));
    if (cached.length > 0) {
      setMessages(cached);
      setLoading(false);
    } else {
      setLoading(true);
      setMessages([]);
    }

    // Always use the ref so a late-loading accessHash doesn't re-trigger this effect
    const hash = accessHashRef.current && accessHashRef.current !== '0'
      ? accessHashRef.current
      : '0';

    // Fetch latest 30 messages first for fast initial render (older messages load on scroll up)
    fetchRealHistory(id, hash, PAGE_SIZE, 0)
      .then((real) => {
        if (cancelled) return;
        const visibleReal = real.filter((m) => !hiddenIdsRef.current.has(m.id));
        setMessages((prev) => {
          // Keep optimistic messages that the fetch raced ahead of
          const pending = prev.filter(
            (m) => (m.status === 'sending' || m.status === 'failed') && !visibleReal.some((r) => r.id === m.id)
          );
          // Keep pages already loaded above the fetched window so re-opening a chat
          // never shrinks its history (and never jumps the scroll position).
          const oldestFetched = visibleReal[0]?.id ?? Number.POSITIVE_INFINITY;
          const olderKept = prev.filter(
            (m) => m.id < oldestFetched && m.status !== 'sending' && m.status !== 'failed'
          );
          const merged = [...olderKept, ...visibleReal, ...pending].sort((a, b) => a.id - b.id) as Msg[];
          // If prev already matches, avoid triggering an unnecessary full list re-render
          if (prev.length === merged.length && prev.length > 0) {
            const hasChange = merged.some((rm, idx) => {
              const pm = prev[idx];
              const pmEdit = (pm as Msg & { editDate?: number } | undefined)?.editDate;
              const rmEdit = (rm as Msg & { editDate?: number }).editDate;
              return !pm || pm.id !== rm.id || pm.status !== rm.status || pmEdit !== rmEdit;
            });
            if (!hasChange) return prev;
          }
          return merged;
        });
        hasMoreOlderRef.current = visibleReal.length >= PAGE_SIZE;
        setHasMoreOlder(hasMoreOlderRef.current);
        const latestId = visibleReal.at(-1)?.id;
        if (latestId) {
          markHistoryRead(id, latestId, hash).catch(() => {});
          updateUnread(id, 0);
        }

        // Silent background sync for fresh outbox max id without blocking message display
        fetchPeerReadOutboxMaxId(id, hash).then((freshOutbox) => {
          if (cancelled || !freshOutbox) return;
          setMessages((prev) => {
            const updated = prev.map((m) =>
              m.out && m.id <= freshOutbox ? { ...m, status: 'read' as const } : m
            );
            conversationMessagesCache.set(id, updated);
            return updated;
          });
        }).catch(() => {});
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err = e as { error_message?: string; message?: string };
        toast(err?.error_message || err?.message || 'Failed to load messages', 'error');
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });

    fetchPinnedMessage(id, hash).then((pm) => {
      if (!cancelled) setPinnedMsg(pm);
    }).catch(() => {});

    return () => {
      cancelled = true;
    };
    // Only re-run when the chat id changes — accessHash is read from ref to avoid double-fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, updateUnread]);

  // Single scroll driver: pin before paint whenever the newest message changes and
  // the user is at the bottom (always for their own messages). Late content growth
  // (media, fonts) is handled by the ResizeObserver below.
  const lastMessage = messages[messages.length - 1];
  const lastMessageId = lastMessage?.id ?? 0;
  useLayoutEffect(() => {
    if (!lastMessageId || searchActiveRef.current) return;
    if (!stickToBottomRef.current && !lastMessage?.out) return;
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    el.scrollTop = el.scrollHeight;
    initialScrolledRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, lastMessageId]);

  const loadOlderMessages = useCallback(async () => {
    if (!isMTProtoConfigured() || !id || searchQuery.trim() || loadingOlderRef.current || !hasMoreOlderRef.current || messagesRef.current.length === 0) return;
    const el = scrollRef.current;
    if (!el) return;

    const oldestId = messagesRef.current[0].id;
    const hash = accessHashRef.current && accessHashRef.current !== '0' ? accessHashRef.current : '0';

    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const older = await fetchRealHistory(id, hash, PAGE_SIZE, 0, oldestId);
      const existingIds = new Set(messagesRef.current.map((m) => m.id));
      const newOlder = older.filter((m) => !existingIds.has(m.id) && !hiddenIdsRef.current.has(m.id));

      if (older.length < PAGE_SIZE || newOlder.length === 0) {
        hasMoreOlderRef.current = false;
        setHasMoreOlder(false);
      }

      if (newOlder.length > 0) {
        // Record scroll anchor before prepending DOM elements
        const anchorEl = document.getElementById(`msg-${oldestId}`);
        if (anchorEl) {
          anchorRef.current = {
            id: oldestId,
            top: anchorEl.getBoundingClientRect().top,
          };
        }

        setMessages((prev) => {
          const existing = new Set(prev.map((m) => m.id));
          const toPrepend = older.filter((m) => !existing.has(m.id));
          if (toPrepend.length === 0) return prev;
          const updated = [...toPrepend, ...prev].sort((a, b) => a.id - b.id);
          conversationMessagesCache.set(id, updated);
          return updated;
        });
      }
    } catch {
      // ignore network errors during older message load
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [id, searchQuery]);

  // Seamless scroll anchoring: maintain exact visible position when older messages are prepended
  useLayoutEffect(() => {
    if (!anchorRef.current || !scrollRef.current) return;
    const { id: anchorId, top: prevTop } = anchorRef.current;
    anchorRef.current = null;

    const anchorEl = document.getElementById(`msg-${anchorId}`);
    if (anchorEl && scrollRef.current) {
      const currentTop = anchorEl.getBoundingClientRect().top;
      const delta = currentTop - prevTop;
      if (Math.abs(delta) > 0.5) {
        scrollRef.current.scrollTop += delta;
      }
    }
  }, [messages]);

  // If initial batch doesn't fill the screen, load older messages automatically
  useEffect(() => {
    if (loading || loadingOlder || !hasMoreOlder || messages.length === 0 || searchQuery.trim()) return;
    const el = scrollRef.current;
    if (el && el.scrollHeight <= el.clientHeight + 100) {
      loadOlderMessages();
    }
  }, [loading, loadingOlder, hasMoreOlder, messages.length, searchQuery, loadOlderMessages]);

  useEffect(() => {
    const contentEl = contentRef.current;
    const el = scrollRef.current;
    if (!contentEl || !el || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (!stickToBottomRef.current || searchActiveRef.current) return;
      // Pin synchronously inside the resize callback so growth (media, fonts) never
      // paints one frame above the bottom.
      if (el) el.scrollTop = el.scrollHeight;
    });

    observer.observe(contentEl);
    return () => observer.disconnect();
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distFromBottom < 120;
    setShowScrollBottom(distFromBottom > 240);

    // Only allow older message loading AFTER initial scroll to bottom has completed!
    if (initialScrolledRef.current && !searchQuery.trim() && el.scrollTop < 120 && hasMoreOlder && !loadingOlderRef.current) {
      loadOlderMessages();
    }
  };

  useEffect(() => {
    if (!partnerAction || !stickToBottomRef.current || searchActiveRef.current) return;
    scrollToBottom('instant');
  }, [partnerAction, scrollToBottom]);

  // Real-time incoming messages, typing indicators & outbox read receipts
  useEffect(() => {
    if (!isMTProtoConfigured() || !id) return;
    let unsub: (() => void) | undefined;
    try {
      unsub = onMTProtoUpdate((ev) => {
        const updates = ev.updates ?? (ev.update ? [ev.update] : []);
        for (const u of updates as Array<{
          _: string;
          user_id?: string | number;
          chat_id?: string | number;
          channel_id?: string | number;
          action?: { _?: string };
          max_id?: number;
          peer?: { user_id?: string | number; chat_id?: string | number; channel_id?: string | number };
          message?: {
            id: number;
            message?: string;
            date: number;
            out?: boolean;
            grouped_id?: string | number;
            media?: RawMedia;
            peer_id?: { user_id?: string | number; chat_id?: string | number; channel_id?: string | number };
          };
        }>) {
          if ((u._ === 'updateNewMessage' || u._ === 'updateNewChannelMessage') && u.message) {
            const p = u.message.peer_id;
            const peerKey = p?.user_id ? `u_${p.user_id}` : p?.channel_id ? `c_${p.channel_id}` : p?.chat_id ? `g_${p.chat_id}` : '';
            const isSelfChat = Boolean(chatMeta.isSavedMessages || (myUserId && id === `u_${myUserId}`) || id === 'me');
            const matchesChat = peerKey === id || (isSelfChat && p?.user_id && String(p.user_id) === String(myUserId));
            if (matchesChat) {
              setPartnerAction(null);
              const media = parseMedia(u.message.media);
              const safeUpdateDate = (typeof u.message.date === 'number' && !isNaN(u.message.date) && u.message.date > 0)
                ? u.message.date
                : Math.floor(Date.now() / 1000);
              setMessages((prev) =>
                prev.some((m) => m.id === u.message!.id)
                  ? prev
                  : [
                      ...prev,
                      {
                        id: u.message!.id,
                        text: u.message!.message || '',
                        out: Boolean(u.message!.out),
                        date: safeUpdateDate,
                        status: 'read',
                        media,
                        groupedId: u.message!.grouped_id ? String(u.message!.grouped_id) : undefined,
                      },
                    ]
              );
              if (!u.message.out) {
                markHistoryRead(id, u.message.id, accessHash).catch(() => {});
                if (typeof document !== 'undefined' && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
                  new Notification(chatMeta.title, { body: u.message.message || 'New message' });
                }
              }
              // Scroll pinning for incoming messages is handled by the lastMessage effect
            }
          }
          if (u._ === 'updateEditMessage' && u.message) {
            setMessages((prev) =>
              prev.map((m) => (m.id === u.message!.id ? { ...m, text: u.message!.message || m.text, edited: true } : m))
            );
          }
          if (
            (u._ === 'updateUserTyping' && id === `u_${u.user_id}`) ||
            (u._ === 'updateChatUserTyping' && id === `g_${u.chat_id}`) ||
            (u._ === 'updateChannelUserTyping' && id === `c_${u.channel_id}`)
          ) {
            const label = describeTypingAction(u.action);
            if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
            setPartnerAction(label);
            if (label) {
              typingTimerRef.current = setTimeout(() => setPartnerAction(null), 5000);
            }
          }
          if (u._ === 'updateReadHistoryOutbox' && u.max_id && u.peer) {
            const p = u.peer;
            const peerKey = p.user_id ? `u_${p.user_id}` : p.channel_id ? `c_${p.channel_id}` : p.chat_id ? `g_${p.chat_id}` : '';
            if (peerKey === id) {
              const maxRead = u.max_id;
              setMessages((prev) => prev.map((m) => (m.out && m.id <= maxRead ? { ...m, status: 'read' } : m)));
            }
          }
        }
      });
    } catch {
      // ignore
    }
    return () => {
      unsub?.();
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    };
  }, [id, accessHash, chatMeta.title]);

  // ── Periodic poll: fetch newest messages every 8 s when the tab is visible ──
  useEffect(() => {
    if (!isMTProtoConfigured() || !id) return;
    let cancelled = false;

    const poll = async () => {
      if (cancelled || document.hidden) return;
      const hash = accessHashRef.current && accessHashRef.current !== '0' ? accessHashRef.current : '0';
      try {
        const fresh = await fetchRealHistory(id, hash, 20, 0);
        if (cancelled || fresh.length === 0) return;
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const newOnes = fresh.filter((m) => !existingIds.has(m.id) && !hiddenIdsRef.current.has(m.id));
          if (newOnes.length === 0) return prev;
          const merged = [...prev, ...newOnes].sort((a, b) => a.id - b.id);
          conversationMessagesCache.set(id, merged);
          return merged;
        });
      } catch {
        // silent – don't disrupt UX
      }
    };

    const iv = setInterval(poll, 8_000);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // ── Server-backed in-chat search (falls back to loaded messages while empty/unavailable) ──
  useEffect(() => {
    const q = searchQuery.trim();
    if (!searchOpen || q.length < 2 || !id || id.startsWith('ai_') || !isMTProtoConfigured()) {
      setRemoteSearch(null);
      setIsSearchPending(false);
      return;
    }
    let cancelled = false;
    setIsSearchPending(true);
    const timer = setTimeout(() => {
      const hash = accessHashRef.current && accessHashRef.current !== '0' ? accessHashRef.current : '0';
      searchPeerMessages(id, hash, q, 50)
        .then((res) => {
          if (!cancelled) setRemoteSearch({ q: q.toLowerCase(), msgs: mapSearchResults(res, id) });
        })
        .catch(() => {
          if (!cancelled) setRemoteSearch(null);
        })
        .finally(() => {
          if (!cancelled) setIsSearchPending(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchOpen, id]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    if (remoteSearch && remoteSearch.q === q) return remoteSearch.msgs;
    return messages.filter((m) => m.text.toLowerCase().includes(q));
  }, [messages, searchQuery, remoteSearch]);

  const topicFilteredMessages = useMemo(() => {
    if (!activeTopic) return visibleMessages;
    if (topicMessages && topicMessages.length > 0) {
      const byId = new Map(visibleMessages.map((m) => [m.id, m]));
      return topicMessages.map((tm) => byId.get(tm.id) ?? tm);
    }
    if (topicMsgIds) return visibleMessages.filter((m) => topicMsgIds.has(m.id));
    return visibleMessages;
  }, [visibleMessages, activeTopic, topicMessages, topicMsgIds]);

  const groups = useMemo(() => groupByDateAndSender(topicFilteredMessages), [topicFilteredMessages]);

  const handleSend = async (text: string) => {
    if (editingId) {
      const targetId = editingId;
      setEditingId(null);
      setMessages((prev) => prev.map((m) => (m.id === targetId ? { ...m, text, edited: true } : m)));
      if (isMTProtoConfigured() && id) {
        try {
          await editRealMessage(id, targetId, text, accessHash);
          toast('Message updated', 'success');
        } catch (e: unknown) {
          const err = e as { error_message?: string; message?: string };
          toast(err?.error_message || err?.message || 'Edit failed', 'error');
        }
      }
      return;
    }

    const msg: Msg = {
      id: Date.now(),
      text,
      out: true,
      date: Date.now() / 1000,
      status: 'sending',
      ...(replyTo ? { replyTo } : {}),
    };
    setMessages(m => [...m, msg]);
    const currentReply = replyTo ?? undefined;
    setReplyTo(null);

    // AI Companion Chat via Cloudflare Workers AI (Llama 3.3 70B Fast)
    if (id?.startsWith('ai_') || (chatMeta as any).isAiChat) {
      setMessages((m) => m.map((x) => (x.id === msg.id ? { ...x, status: 'sent' } : x)));
      updateLastMessage(id, text, Math.floor(Date.now() / 1000), true, true);
      setPartnerAction('typing');

      try {
        const pId = (chatMeta as any).aiPersonaId || id.replace('ai_', '');
        const persona = getPersonaConfig(pId as AIPersona) || customPersonas.find((c) => c.id === pId);
        let systemPrompt =
          persona?.systemPrompt ||
          `You are ${chatMeta.title}, a helpful, friendly, natural conversational Telegram AI companion. Respond in the user's language (natively supporting Khmer and English), with a lively, expressive, friendly tone. Keep answers conversational, authentic, and clear.`;

        // If chatting with Finance Guru or financial advisor persona, inject user's live ERP transactions ledger
        if (pId === 'financemaster' || pId.toLowerCase().includes('finance')) {
          try {
            const rawTx = typeof window !== 'undefined' ? localStorage.getItem('tg_bank_transactions_v1') : null;
            if (rawTx) {
              const txs = JSON.parse(rawTx);
              if (Array.isArray(txs) && txs.length > 0) {
                let netUSD = 0;
                let netKHR = 0;
                txs.forEach((t: any) => {
                  if (t.currency === 'USD') netUSD += t.type === 'credit' ? t.amount : -t.amount;
                  else netKHR += t.type === 'credit' ? t.amount : -t.amount;
                });
                const summary = txs
                  .slice(0, 10)
                  .map(
                    (t: any) =>
                      `• ${t.date}: [${t.bank}] ${t.type === 'credit' ? '+' : '-'}${t.currency === 'USD' ? '$' : ''}${Number(t.amount).toLocaleString()}${t.currency === 'KHR' ? ' KHR' : ''} — ${t.description}${t.counterparty ? ` (${t.counterparty})` : ''}`
                  )
                  .join('\n');

                systemPrompt += `\n\n[USER'S LIVE ERP BANK TRANSACTIONS LEDGER]\nTotal Net Balance: $${netUSD.toLocaleString(undefined, { minimumFractionDigits: 2 })} USD | ៛${netKHR.toLocaleString()} KHR\nRecent ERP Transactions:\n${summary}\n\nYou have full visibility of the user's ERP and bank transactions above. When the user asks for financial summaries, budget reviews, profit/loss breakdown, or cashflow insights, cite these real figures accurately.`;
              }
            }
          } catch {}
        }

        // Build history with all current messages
        const history: ChatMessage[] = messagesRef.current
          .concat(msg)
          .filter((m) => m.text && !m.media)
          .slice(-14)
          .map((m) => ({
            role: m.out ? ('user' as const) : ('assistant' as const),
            content: m.text,
          }));

        const reply = await cfChat(history, systemPrompt);

        if (reply) {
          const aiMsg: Msg = {
            id: Date.now() + 1,
            text: reply,
            out: false,
            date: Date.now() / 1000,
            status: 'sent',
            sender: {
              peerId: 0,
              name: chatMeta.title,
              letters: chatMeta.avatarLetters,
              color: chatMeta.avatarColor,
              peerType: 'user',
            },
          };
          setMessages((prev) => [...prev, aiMsg]);
          updateLastMessage(id, reply, Math.floor(Date.now() / 1000), false, true);
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : 'Cloudflare AI error';
        console.error('[AI Chat Error]', err);
        toast(`AI response failed: ${errMsg}`, 'error');
      } finally {
        setPartnerAction(null);
      }
      return;
    }

    if (!isMTProtoConfigured() || !id) {
      toast('Configure MTProto API keys in .env.local to send messages', 'error');
      return;
    }

    try {
      const serverMsgId = await sendRealTextMessage(id, text, accessHash, currentReply, activeTopic?.id);
      if (serverMsgId) {
        setMessages((m) => replaceTempMessage(m, msg.id, serverMsgId));
        registerSentInTopic(serverMsgId);
      } else {
        setMessages((m) => m.map((x) => (x.id === msg.id ? { ...x, status: 'sent' } : x)));
      }
      updateLastMessage(id, text, Math.floor(Date.now() / 1000), true, false);
    } catch (e: unknown) {
      setMessages((m) => m.filter((x) => x.id !== msg.id));
      const err = e as { error_message?: string; message?: string };
      toast(err?.error_message || err?.message || 'Failed to send message', 'error');
    }
  };

  const startMediaUpload = async (
    tempId: number,
    file: File,
    asDocument: boolean,
    kind: 'voice' | 'photo' | 'video' | 'document',
    meta: { localUrl: string; width?: number; height?: number; duration?: number }
  ) => {
    if (!isMTProtoConfigured() || !id) return;
    const chatId = id;
    const chatHash = accessHash;
    const topicId = activeTopic?.id;
    const previousDialog = kind === 'voice' ? useDialogsStore.getState().dialogs.find((d) => d.id === chatId) : undefined;
    const sentAt = Math.floor(Date.now() / 1000);
    const optimisticMediaMeta: DialogMediaMeta | undefined =
      kind === 'voice'
        ? {
            kind,
            id: String(tempId),
            accessHash: '0',
            mimeType: file.type,
            fileName: file.name,
            pending: true,
            ...(meta.duration ? { duration: meta.duration } : {}),
          }
        : kind === 'document'
        ? {
            kind,
            id: String(tempId),
            accessHash: '0',
            mimeType: file.type,
            fileName: file.name,
            size: file.size,
            pending: true,
            uploadProgress: 0,
          }
        : undefined;
    const optimisticLabel = kind === 'voice' ? 'Voice message' : file.name;

    const setTempMedia = (patch: Partial<MediaAttachment>, status?: 'sending' | 'failed' | 'sent') => {
      setMessages((m) =>
        m.map((x) =>
          x.id === tempId
            ? { ...x, ...(status ? { status } : {}), media: x.media ? { ...x.media, ...patch } : x.media }
            : x
        )
      );
    };

    const run = async () => {
      if (optimisticMediaMeta) {
        updateLastMessage(chatId, optimisticLabel, sentAt, true, false, optimisticMediaMeta);
      }
      try {
        const res = await uploadAndSendMedia(
          chatId,
          file,
          chatHash,
          '',
          asDocument,
          (pct) => {
            setTempMedia({ uploadProgress: pct });
            if (optimisticMediaMeta?.kind === 'document') {
              useDialogsStore.getState().updateLastMessage(chatId, optimisticLabel, sentAt, true, false, {
                ...optimisticMediaMeta,
                uploadProgress: pct,
              });
            }
          },
          topicId,
          kind === 'video' && meta.width && meta.height
            ? { duration: meta.duration ?? 0, width: meta.width, height: meta.height }
            : undefined,
          kind === 'voice' ? meta.duration : undefined
        );
        const sentId = extractSentMessageId(res);
        if (sentId) {
          setMessages((m) => replaceTempMessage(m, tempId, sentId));
          registerSentInTopic(sentId);
        } else {
          setTempMedia({ uploadProgress: undefined, uploadError: undefined }, 'sent');
        }
        retryHandlersRef.current.delete(tempId);
        const label = kind === 'voice' ? 'Voice message' : kind === 'photo' ? 'Photo' : kind === 'video' ? 'Video' : file.name;
        updateLastMessage(chatId, label, Math.floor(Date.now() / 1000), true, false, {
          kind,
          id: String(tempId),
          accessHash: '0',
          mimeType: file.type,
          fileName: file.name,
          size: file.size,
          ...(kind === 'voice' && meta.duration ? { duration: meta.duration } : {}),
        });
      } catch (e: unknown) {
        const err = e as { error_message?: string; message?: string };
        const message = err?.error_message || err?.message || `Failed to send ${file.name}`;
        setTempMedia({ uploadProgress: undefined, uploadError: message }, 'failed');
        if (kind === 'voice' && optimisticMediaMeta && previousDialog) {
          const current = useDialogsStore.getState().dialogs.find((d) => d.id === chatId);
          if (current?.lastMessageMedia?.pending && current.lastMessageMedia.id === String(tempId)) {
            updateLastMessage(
              chatId,
              previousDialog.lastMessage,
              previousDialog.lastMessageDate,
              Boolean(previousDialog.lastMessageOut),
              Boolean(previousDialog.lastMessageRead),
              previousDialog.lastMessageMedia
            );
          }
        } else if (optimisticMediaMeta?.kind === 'document') {
          useDialogsStore.getState().updateLastMessage(chatId, optimisticLabel, sentAt, true, false, {
            ...optimisticMediaMeta,
            pending: false,
            uploadProgress: undefined,
            uploadError: message,
          });
        }
        toast(message, 'error');
      }
    };
    retryHandlersRef.current.set(tempId, run);
    await run();
  };

  const handleSendFiles = async (files: FileList | File[], asDocument = false) => {
    if (!isMTProtoConfigured() || !id) return;
    for (const file of Array.from(files)) {
      const tempId = Date.now() + Math.random();
      const localUrl = URL.createObjectURL(file);
      const isVoice = file.name.startsWith('voice-') || file.type.startsWith('audio/');
      const isPhoto = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      const kind: 'voice' | 'photo' | 'video' | 'document' = isVoice
        ? 'voice'
        : asDocument
        ? 'document'
        : isPhoto
        ? 'photo'
        : isVideo
        ? 'video'
        : 'document';

      sendTyping(
        id,
        accessHash,
        kind === 'photo'
          ? 'sendMessageUploadPhotoAction'
          : kind === 'video'
          ? 'sendMessageUploadVideoAction'
          : kind === 'voice'
          ? 'sendMessageUploadAudioAction'
          : 'sendMessageUploadDocumentAction'
      ).catch(() => {});

      // Probe dimensions/duration first so the bubble reserves the exact final size
      // before any skeleton or local preview paints.
      let width: number | undefined;
      let height: number | undefined;
      let duration: number | undefined;
      if (kind === 'voice') {
        duration = await probeAudioDuration(localUrl);
      } else if (kind === 'photo') {
        const dims = await probeImageDimensions(localUrl);
        width = dims?.width;
        height = dims?.height;
      } else if (kind === 'video') {
        const meta = await probeVideoMeta(localUrl);
        width = meta?.width || undefined;
        height = meta?.height || undefined;
        duration = meta?.duration || undefined;
      }

      setMessages((m) => [
        ...m,
        {
          id: tempId,
          text: '',
          out: true,
          date: Date.now() / 1000,
          status: 'sending',
          media: {
            kind,
            id: String(tempId),
            accessHash: '0',
            mimeType: file.type,
            fileName: file.name,
            size: file.size,
            localUrl,
            ...(width ? { width } : {}),
            ...(height ? { height } : {}),
            ...(duration ? { duration } : {}),
            uploadProgress: 0,
          },
        },
      ]);

      await startMediaUpload(tempId, file, asDocument, kind, { localUrl, width, height, duration });
    }
  };

  const handleRetryMessage = async (msgId: number) => {
    const handler = retryHandlersRef.current.get(msgId);
    if (!handler) return;
    setMessages((m) =>
      m.map((x) =>
        x.id === msgId
          ? {
              ...x,
              status: 'sending' as const,
              media: x.media
                ? {
                    ...x.media,
                    uploadError: undefined,
                    ...(typeof x.media.uploadProgress === 'number' ? { uploadProgress: 0 } : {}),
                  }
                : x.media,
            }
          : x
      )
    );
    await handler();
  };

  const markSendFailed = (tempId: number, message: string) => {
    setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, status: 'failed' as const } : x)));
    toast(message, 'error');
  };

  const handleSendSticker = async (s: StickerItem) => {
    if (!isMTProtoConfigured() || !id) return;
    const chatId = id;
    const chatHash = accessHash;
    const topicId = activeTopic?.id;
    const tempId = Date.now();
    const isGif = s.mimeType === 'video/mp4';
    setMessages((m) => [
      ...m,
      {
        id: tempId,
        text: '',
        out: true,
        date: Date.now() / 1000,
        status: 'sending',
        media: {
          kind: isGif ? 'video' : 'sticker',
          id: s.id,
          accessHash: s.accessHash,
          fileReference: s.fileReference,
          dcId: s.dcId,
          mimeType: s.mimeType,
          thumbSize: s.thumbSize,
          fileName: `Sticker ${s.alt}`,
        },
      },
    ]);
    const run = async () => {
      try {
        const res = await sendRealSticker(chatId, s, chatHash, topicId);
        const sentId = extractSentMessageId(res);
        if (sentId) {
          setMessages((m) => replaceTempMessage(m, tempId, sentId));
          registerSentInTopic(sentId);
        } else {
          setMessages((m) => {
            const hasRealDuplicate = m.some(
              (x) => x.id !== tempId && x.out && x.media?.id === s.id && Math.abs(x.date - tempId / 1000) < 15
            );
            if (hasRealDuplicate) return m.filter((x) => x.id !== tempId);
            return m.map((x) => (x.id === tempId ? { ...x, status: 'sent' } : x));
          });
        }
        retryHandlersRef.current.delete(tempId);
      } catch {
        markSendFailed(tempId, 'Failed to send sticker');
      }
    };
    retryHandlersRef.current.set(tempId, run);
    await run();
  };

  const handleSendLocation = async (lat: number, long: number) => {
    if (!isMTProtoConfigured() || !id) return;
    const chatId = id;
    const chatHash = accessHash;
    const tempId = Date.now();
    setMessages((m) => [
      ...m,
      {
        id: tempId,
        text: '',
        out: true,
        date: Date.now() / 1000,
        status: 'sending',
        media: { kind: 'geo', id: 'geo', accessHash: '0', lat, long },
      },
    ]);
    const run = async () => {
      try {
        await sendRealGeo(chatId, lat, long, chatHash);
        setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, status: 'sent' } : x)));
        retryHandlersRef.current.delete(tempId);
      } catch {
        markSendFailed(tempId, 'Failed to send location');
      }
    };
    retryHandlersRef.current.set(tempId, run);
    await run();
  };

  const handleSendContact = async (c: RealContactItem) => {
    if (!isMTProtoConfigured() || !id) return;
    const chatId = id;
    const chatHash = accessHash;
    const tempId = Date.now();
    setMessages((m) => [
      ...m,
      {
        id: tempId,
        text: '',
        out: true,
        date: Date.now() / 1000,
        status: 'sending',
        media: { kind: 'contact', id: 'contact', accessHash: '0', contactName: c.name, contactPhone: c.phone },
      },
    ]);
    const run = async () => {
      try {
        await sendRealContact(chatId, c.phone.replace(/\+/g, ''), c.name, '', chatHash);
        setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, status: 'sent' } : x)));
        retryHandlersRef.current.delete(tempId);
      } catch {
        markSendFailed(tempId, 'Failed to share contact');
      }
    };
    retryHandlersRef.current.set(tempId, run);
    await run();
  };

  const handleSendPoll = async (question: string, options: string[]) => {
    if (!isMTProtoConfigured() || !id) return;
    const chatId = id;
    const chatHash = accessHash;
    const topicId = activeTopic?.id;
    const tempId = Date.now();
    setMessages((m) => [
      ...m,
      {
        id: tempId,
        text: '',
        out: true,
        date: Date.now() / 1000,
        status: 'sending',
        media: { kind: 'poll', id: 'poll', accessHash: '0', pollQuestion: question, pollOptions: options },
      },
    ]);
    const run = async () => {
      try {
        const res = await sendRealPoll(chatId, question, options, chatHash, topicId);
        const sentId = extractSentMessageId(res);
        if (sentId) {
          setMessages((m) => replaceTempMessage(m, tempId, sentId));
          registerSentInTopic(sentId);
        } else {
          setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, status: 'sent' } : x)));
        }
        retryHandlersRef.current.delete(tempId);
      } catch {
        markSendFailed(tempId, 'Failed to create poll');
      }
    };
    retryHandlersRef.current.set(tempId, run);
    await run();
  };

  const handlePin = async (msgId: number) => {
    const target = messages.find((m) => m.id === msgId);
    if (target) setPinnedMsg(target);
    if (isMTProtoConfigured() && id) {
      try {
        await pinRealMessage(id, msgId, false, accessHash);
        toast('Message pinned', 'success');
      } catch {
        toast('Could not pin message', 'error');
      }
    }
  };

  const handleDeleteConfirm = async (revoke: boolean) => {
    if (!deleteTargetIds?.length) return;
    const ids = deleteTargetIds;
    setDeleteTargetIds(null);
    setSelectMode(false);
    setSelectedIds([]);
    const localOnlyIds: number[] = [];
    for (const msgId of ids) {
      const msg = messages.find((m) => m.id === msgId);
      if (msg && (msg.status === 'failed' || msg.status === 'sending')) {
        localOnlyIds.push(msgId);
        retryHandlersRef.current.delete(msgId);
        if (msg.media?.localUrl) URL.revokeObjectURL(msg.media.localUrl);
      }
    }
    const serverIds = ids.filter((msgId) => !localOnlyIds.includes(msgId));
    if (id && serverIds.length > 0) hideMessages(id, serverIds);
    setMessages((m) => m.filter((x) => !ids.includes(x.id)));
    if (revoke && isMTProtoConfigured() && serverIds.length > 0) {
      try {
        await deleteRealMessages(serverIds);
      } catch {
        toast('Could not delete for everyone', 'error');
        return;
      }
    }
    toast(revoke ? 'Deleted for everyone' : 'Deleted for you', 'success');
  };

  const handleClearChat = useCallback(async () => {
    if (!id) return;
    if (isMTProtoConfigured() && !id.startsWith('ai_')) {
      const hash = accessHashRef.current && accessHashRef.current !== '0' ? accessHashRef.current : '0';
      try {
        await clearRealHistory(id, hash, false);
      } catch {
        toast('Could not clear chat', 'error');
        return;
      }
    }
    hiddenIdsRef.current = new Set();
    persistHiddenMsgIds(id, hiddenIdsRef.current);
    for (const msg of messagesRef.current) {
      if (msg.media?.localUrl) URL.revokeObjectURL(msg.media.localUrl);
    }
    retryHandlersRef.current.clear();
    setMessages([]);
    setCachedMessages(id, []);
    toast('Chat cleared', 'success');
  }, [id]);

  const toggleSelect = (msgId: number) => {
    setSelectedIds((prev) => (prev.includes(msgId) ? prev.filter((x) => x !== msgId) : [...prev, msgId]));
  };

  const handleReact = (msgId: number, emoji: string, remove = false) => {
    const normalized = emoji.replace(/\uFE0F/g, '');
    const prevSnapshot = messages.find((m) => m.id === msgId)?.reactions;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        const curr = m.reactions ?? [];
        const existing = curr.find((r) => r.emoji.replace(/\uFE0F/g, '') === normalized);
        const next = remove
          ? curr
              .map((r) => (r.emoji.replace(/\uFE0F/g, '') === normalized ? { ...r, count: r.count - 1, chosen: false } : r))
              .filter((r) => r.count > 0)
          : existing
          ? curr.map((r) => (r.emoji.replace(/\uFE0F/g, '') === normalized ? { ...r, count: r.count + 1, chosen: true } : r))
          : [...curr, { emoji: normalized, count: 1, chosen: true }];
        return { ...m, reactions: next };
      })
    );
    if (isMTProtoConfigured() && id) {
      sendRealReaction(id, msgId, remove ? '' : normalized, accessHash).catch((e: unknown) => {
        setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions: prevSnapshot } : m)));
        const err = e as { error_message?: string; message?: string };
        toast(err?.error_message || err?.message || 'Failed to update reaction', 'error');
      });
    }
  };

  const handleForwardTo = async (targetChatId: string, targetAccessHash = '0') => {
    if (!forwardMsgIds?.length || !id) return;
    const idsToForward = forwardMsgIds;
    setForwardMsgIds(null);
    setSelectMode(false);
    setSelectedIds([]);
    if (!isMTProtoConfigured()) return;
    try {
      await forwardRealMessages(id, targetChatId, idsToForward, accessHash, targetAccessHash);
      toast(idsToForward.length > 1 ? `Forwarded ${idsToForward.length} messages` : 'Message forwarded', 'success');
    } catch (e: unknown) {
      const err = e as { error_message?: string; message?: string };
      toast(err?.error_message || err?.message || 'Forward failed', 'error');
    }
  };

  const replyMsg = replyTo ? messages.find(m => m.id === replyTo) : null;
  const editMsg  = editingId ? messages.find(m => m.id === editingId) : null;

  if ('isForum' in chatMeta && chatMeta.isForum && !activeTopic) {
    return (
      <ForumTopicsView
        groupTitle={chatMeta.title}
        channelId={chatMeta.peerId}
        accessHash={accessHash}
        onBack={() => router.back()}
        onSelectTopic={(t) => setActiveTopic(t)}
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-tg-bg relative">
      {/* Header */}
      {selectMode ? (
        <div className="flex items-center justify-between px-4 pb-3 pt-2 bg-tg-bg safe-top border-b border-tg-border/20 [data-theme='manga']_&:border-b-0 [data-theme='zen']_&:border-b-0 shrink-0">
          <button
            onClick={() => { setSelectMode(false); setSelectedIds([]); handleClearChat(); }}
            className="text-rose-500 text-sm font-medium"
          >
            Clear Chat
          </button>
          <span className="text-tg-text font-semibold text-sm">{selectedIds.length} Selected</span>
          <button
            onClick={() => { setSelectMode(false); setSelectedIds([]); }}
            className="text-tg-blue text-sm font-semibold"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 px-3 pb-2.5 pt-2 bg-tg-bg/85 backdrop-blur-2xl safe-top border-b border-tg-border/15 [data-theme='manga']_&:border-b-0 [data-theme='zen']_&:border-b-0 shrink-0">
        <button
          onClick={() => router.push('/dialogs')}
          className="w-9 h-9 -ml-1 rounded-full flex items-center justify-center text-tg-blue active:scale-95 transition-transform shrink-0"
          aria-label="Back"
        >
          <svg className="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7"/>
          </svg>
        </button>

        <button
          className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
          onClick={() => {
            if ((chatMeta as any).isAiChat) {
              router.push('/ai');
            } else {
              router.push(`/profile/${chatMeta.isSavedMessages ? 'me' : chatMeta.peerId}`);
            }
          }}
        >
          <Avatar
            chatId={chatMeta.id}
            src={(chatMeta as any).avatarUrl}
            letters={chatMeta.avatarLetters}
            color={chatMeta.avatarColor}
            size="sm"
            online={chatMeta.isOnline}
            isSavedMessages={chatMeta.isSavedMessages}
            peerType={chatMeta.peerType}
            peerId={chatMeta.peerId}
            accessHash={accessHash}
            hasPhoto={chatMeta.hasPhoto}
            photoId={chatMeta.photoId}
            dcId={chatMeta.dcId}
          />
          <div className="text-left min-w-0">
            <p className="text-tg-text font-semibold text-[16px] leading-normal truncate py-0.5">{chatMeta.title}</p>
            <p className={`text-[12px] font-normal leading-normal ${partnerAction || chatMeta.isOnline ? 'text-emerald-400' : 'text-tg-text-hint'}`}>
              {partnerAction
                ? `• ${partnerAction}…`
                : (chatMeta as any).isAiChat
                ? '• AI Companion'
                : chatMeta.isSavedMessages
                ? '• Cloud Storage'
                : chatMeta.isOnline
                ? '• Online'
                : chatMeta.peerType === 'channel'
                ? '• Channel'
                : chatMeta.peerType === 'chat'
                ? '• Group'
                : '• Offline'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => { setSearchOpen((v) => !v); setSearchQuery(''); }}
            className="w-8.5 h-8.5 w-[34px] h-[34px] rounded-full bg-tg-surface/70 border border-tg-border/20 flex items-center justify-center text-tg-text-secondary active:opacity-60 transition-opacity"
            aria-label="Search chat"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z"/>
            </svg>
          </button>
          <button
            onClick={() => setMenuOpen(true)}
            className="w-[34px] h-[34px] rounded-full bg-tg-surface/70 border border-tg-border/20 flex items-center justify-center text-tg-text-secondary active:opacity-60 transition-opacity"
            aria-label="More options"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="5"  r="1.3" fill="currentColor"/>
              <circle cx="12" cy="12" r="1.3" fill="currentColor"/>
              <circle cx="12" cy="19" r="1.3" fill="currentColor"/>
            </svg>
          </button>
        </div>
      </div>
      )}

      {/* Pinned Message Banner */}
      {pinnedMsg && (
        <div className="px-3 py-2 bg-tg-bg-secondary border-b border-tg-border/35 flex items-center gap-2.5 shrink-0">
          <Pin className="w-4 h-4 text-tg-blue shrink-0" />
          <button
            onClick={() => document.getElementById(`msg-${pinnedMsg.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className="flex-1 text-left min-w-0"
          >
            <p className="text-tg-blue text-[11px] font-semibold">Pinned Message</p>
            <p className="text-tg-text-secondary text-xs truncate">{pinnedMsg.text}</p>
          </button>
          <button
            onClick={() => {
              const pid = pinnedMsg.id;
              setPinnedMsg(null);
              if (isMTProtoConfigured() && id) pinRealMessage(id, pid, true, accessHash).catch(() => {});
            }}
            className="text-tg-text-hint p-1"
            aria-label="Unpin"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {searchOpen && (
        <div className="px-3 py-2 bg-tg-bg border-b border-tg-border/35 flex items-center gap-2 shrink-0">
          <div className="flex-1 relative flex items-center">
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search in conversation..."
              className="w-full bg-tg-surface rounded-xl pl-3 pr-9 py-2 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none"
            />
            {isSearchPending && (
              <Loader2 className="absolute right-3 w-4 h-4 text-tg-blue animate-spin pointer-events-none" />
            )}
          </div>
          <button onClick={() => { setSearchOpen(false); setSearchQuery(''); }} className="text-tg-blue text-xs font-medium px-2">
            Done
          </button>
        </div>
      )}

      {/* Messages with Chat Wallpaper */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <ChatWallpaperLayer
          wallpaper={chatWallpaper}
          customImage={chatWallpaperImage}
          dim={chatWallpaperDim}
          blur={chatWallpaperBlur}
        />
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onTouchStart={() => {
            const active = document.activeElement as HTMLElement | null;
            if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
              active.blur();
            }
          }}
          className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-hide px-3 pt-2 pb-4 overscroll-contain [overflow-anchor:none]"
        >
        {/* Inner flex-col with mt-auto so messages anchor to bottom when few messages exist, without flex-end scroll clipping */}
        <div ref={contentRef} className="min-h-full flex flex-col">
        <div className="mt-auto" />
        {loading && messages.length === 0 && (
          <MessageSkeletonList />
        )}
        {!loading && groups.length === 0 && (
          searchQuery.trim() ? (
            isSearchPending ? (
              <p className="text-tg-text-hint text-sm text-center mt-12 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-tg-blue" />
                <span>Searching…</span>
              </p>
            ) : (
              <p className="text-tg-text-hint text-sm text-center mt-12">No results for &ldquo;{searchQuery.trim()}&rdquo;</p>
            )
          ) : (
            <p className="text-tg-text-hint text-sm text-center mt-12">No messages yet</p>
          )
        )}
        {groups.map((group, gIdx) => (
          <div key={`group-${group.runs[0]?.messages[0]?.id ?? gIdx}`}>
            <div className="flex items-center justify-center my-3">
              <span data-date-divider="true" className="bg-tg-bg-secondary/90 border border-tg-border/35  text-tg-text-hint text-xs px-3 py-1 rounded-full">
                {group.label}
              </span>
            </div>
            {group.runs.map((run, rIdx) => (
              <BubbleGroup key={`run-${run.messages[0]?.id ?? rIdx}`} align={run.out ? 'end' : 'start'}>
                {run.messages.map((msg, mIdx) => (
                  <MessageBubble
                    key={`msg-${msg.id}`}
                    message={msg}
                    hasTail={mIdx === run.messages.length - 1}
                    replyPreviewText={msg.replyTo ? messages.find((x) => x.id === msg.replyTo)?.text : undefined}
                    showAvatar={chatMeta.peerType === 'chat' && mIdx === run.messages.length - 1}
                    showSenderName={mIdx === 0 && chatMeta.peerType === 'chat' && Boolean(msg.sender && msg.sender.peerId !== chatMeta.peerId)}
                    isChannel={chatMeta.peerType === 'channel'}
                    senderMeta={!msg.out && chatMeta.peerType === 'chat' ? (msg.sender ?? {
                      letters: chatMeta.avatarLetters,
                      color: chatMeta.avatarColor,
                      peerType: chatMeta.peerType,
                      peerId: chatMeta.peerId,
                      accessHash,
                      hasPhoto: chatMeta.hasPhoto,
                      photoId: chatMeta.photoId,
                    }) : undefined}
                    selectMode={selectMode}
                    selected={selectedIds.includes(msg.id)}
                    onToggleSelect={toggleSelect}
                    onEnterSelect={(msgId) => { setSelectMode(true); setSelectedIds([msgId]); }}
                    onReply={msgId => { setEditingId(null); setReplyTo(msgId); }}
                    onEdit={msgId => { setReplyTo(null); setEditingId(msgId); }}
                    onPin={handlePin}
                    onDelete={(msgId) => setDeleteTargetIds([msgId])}
                    onForward={msgId => setForwardMsgIds([msgId])}
                    onReact={handleReact}
                    onOpenMedia={(src, type) =>
                      setMediaViewer({
                        src,
                        type,
                        senderName: msg.out ? 'You' : (msg.sender?.name || chatMeta.title),
                        date: msg.date,
                        caption: msg.text,
                        onForward: () => setForwardMsgIds([msg.id]),
                        onReply: () => { setEditingId(null); setReplyTo(msg.id); },
                        onDelete: () => setDeleteTargetIds([msg.id]),
                        isOut: msg.out,
                      })
                    }
                    onOpenForwarded={(chatId) => router.push(`/chat/${chatId}`)}
                    onRetry={handleRetryMessage}
                    onOpenLocation={(loc) =>
                      setLocationPreview({
                        ...loc,
                        sender: !msg.out && !chatMeta.isSavedMessages
                          ? {
                              letters: chatMeta.avatarLetters,
                              color: chatMeta.avatarColor,
                              peerType: chatMeta.peerType,
                              peerId: chatMeta.peerId,
                              accessHash,
                              hasPhoto: chatMeta.hasPhoto,
                              photoId: chatMeta.photoId,
                            }
                          : undefined,
                      })
                    }
                  />
                ))}
              </BubbleGroup>
            ))}
          </div>
        ))}
        {partnerAction && (
          <div className="flex items-end justify-start gap-1.5 mt-1 mb-1">
            <Avatar
              letters={chatMeta.avatarLetters}
              color={chatMeta.avatarColor}
              size="xs"
              peerType={chatMeta.peerType}
              peerId={chatMeta.peerId}
              accessHash={accessHash}
              hasPhoto={chatMeta.hasPhoto}
              photoId={chatMeta.photoId}
            />
            <div className="bg-tg-bg-secondary border border-tg-border/40 rounded-2xl rounded-bl-[4px] px-4 py-2.5 flex items-center gap-2">
              <div className="flex items-center gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="typing-dot w-1.5 h-1.5 rounded-full bg-tg-text-hint" style={{ animationDelay: `${i * 0.2}s` }} />
                ))}
              </div>
              {partnerAction !== 'typing' && (
                <span className="text-xs text-tg-text-secondary">{partnerAction}…</span>
              )}
            </div>
          </div>
        )}
        <div className="h-3" />
        </div>{/* end flex-col justify-end */}
        </div>

        {loadingOlder && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none text-[11px] font-medium text-tg-text-secondary bg-tg-bg-secondary/90 backdrop-blur-md border border-tg-border/40 rounded-full px-2.5 py-1 ">
            Loading…
          </div>
        )}

        {/* Scroll to Bottom FAB - Anchored cleanly right above composer / action bar */}
        {showScrollBottom && (
          <button
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-tg-bg-secondary/95 backdrop-blur-md border border-tg-border/40  flex items-center justify-center text-tg-text active:scale-95 z-20 hover:bg-tg-bg-secondary"
            aria-label="Scroll to bottom"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {selectMode ? (
        <div className="bg-tg-bg border-t border-tg-border/35 px-6 py-3 safe-bottom flex items-center justify-around shrink-0">
        <button
          disabled={selectedIds.length === 0}
          onClick={() => setDeleteTargetIds(selectedIds)}
          className="p-2 text-rose-500 disabled:opacity-40"
          aria-label="Delete selected"
        >
          <Trash2 className="w-5 h-5" />
        </button>
        <button
          disabled={selectedIds.length === 0}
          onClick={() => {
            const txt = messages.filter(m => selectedIds.includes(m.id)).map(m => m.text).filter(Boolean).join('\n');
            navigator.clipboard.writeText(txt);
            toast('Copied selected messages', 'success');
            setSelectMode(false);
            setSelectedIds([]);
          }}
          className="p-2 text-tg-text disabled:opacity-40"
          aria-label="Copy selected"
        >
          <Copy className="w-5 h-5" />
        </button>
        <button
          disabled={selectedIds.length === 0}
          onClick={() => setForwardMsgIds(selectedIds)}
          className="p-2 text-tg-text disabled:opacity-40"
          aria-label="Forward selected"
        >
          <Forward className="w-5 h-5" />
        </button>
        </div>
      ) : chatPermissions && !chatPermissions.canSendMessages ? (
        /* ── Read-only / restricted banner ── */
        <div className="bg-tg-bg border-t border-tg-border shrink-0 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom,0px))]">
          <div className="flex items-center justify-center gap-2 py-1">
            <svg className="w-4 h-4 text-tg-text-hint shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
            <span className="text-tg-text-hint text-sm text-center leading-tight">
              {chatPermissions.restrictionReason ?? (chatPermissions.isBroadcast ? 'Channel is read-only' : 'You cannot send messages here')}
            </span>
            {chatMeta.peerType === 'channel' && (
              <button
                type="button"
                onClick={handleToggleMute}
                className="ml-2 px-3 py-1 rounded-xl bg-tg-blue/15 text-tg-blue text-xs font-semibold hover:bg-tg-blue/25 active:scale-95 transition-all"
              >
                {muted ? 'Unmute' : 'Mute'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <MessageInput
          initialDraft={initialDraft}
          onDraftChange={(txt) => { if (id) saveDraft(id, txt).catch(() => {}); }}
          onTyping={(action) => { if (isMTProtoConfigured() && id) sendTyping(id, accessHash, action).catch(() => {}); }}
          onSend={handleSend}
          onSendFiles={handleSendFiles}
          onSendSticker={handleSendSticker}
          onSendLocation={handleSendLocation}
          onSendContact={handleSendContact}
          onSendPoll={handleSendPoll}
          replyTo={replyMsg ? { id: replyMsg.id, text: replyMsg.text } : undefined}
          editing={editMsg ? { id: editMsg.id, text: editMsg.text } : undefined}
          onCancelReply={() => setReplyTo(null)}
          onCancelEdit={() => setEditingId(null)}
          canSendMedia={chatPermissions?.canSendMedia ?? true}
          canSendStickers={chatPermissions?.canSendStickers ?? true}
          canSendPolls={chatPermissions?.canSendPolls ?? true}
          recentMessages={messages.slice(-10).map((m) => ({
            sender: m.out ? ('me' as const) : ('them' as const),
            name: m.out ? 'Me' : chatMeta.title,
            text: m.text || '[Media]',
          }))}
        />
      )}

      {/* iOS Delete Message Modal */}
      {deleteTargetIds && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-6 animate-fade-in">
          <div className="w-full max-w-[280px] bg-tg-bg-secondary/95 backdrop-blur-xl border border-tg-border/40 rounded-2xl overflow-hidden  text-center">
            <div className="px-5 pt-5 pb-4">
              <h3 className="text-tg-text font-semibold text-base">Delete Message</h3>
              <p className="text-tg-text-secondary text-xs mt-1.5 leading-relaxed">
                Do you want to delete {deleteTargetIds.length > 1 ? 'these messages' : 'this message'} for everyone or only for yourself?
              </p>
            </div>
            <div className="divide-y divide-tg-border/35 border-t border-tg-border/35">
              <button
                onClick={() => handleDeleteConfirm(true)}
                className="w-full py-3 text-sm font-semibold text-rose-500 active:bg-tg-surface"
              >
                Delete for Everyone
              </button>
              <button
                onClick={() => handleDeleteConfirm(false)}
                className="w-full py-3 text-sm font-semibold text-tg-blue active:bg-tg-surface"
              >
                Delete for Me
              </button>
              <button
                onClick={() => setDeleteTargetIds(null)}
                className="w-full py-3 text-sm font-medium text-tg-text-secondary active:bg-tg-surface"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <ForumTopicsSheet
        open={topicsOpen}
        onClose={() => setTopicsOpen(false)}
        channelId={chatMeta.peerId}
        accessHash={accessHash}
        activeTopicId={activeTopic?.id ?? null}
        onSelectTopic={(t) => setActiveTopic(t)}
      />

      {mediaViewer && (
        <MediaViewer
          src={mediaViewer.src}
          type={mediaViewer.type}
          senderName={mediaViewer.senderName}
          date={mediaViewer.date}
          caption={mediaViewer.caption}
          onForward={mediaViewer.onForward}
          onReply={mediaViewer.onReply}
          onDelete={mediaViewer.onDelete}
          isOut={mediaViewer.isOut}
          onClose={() => setMediaViewer(null)}
        />
      )}

      {locationPreview && (
        <LocationPreviewModal
          location={locationPreview}
          onClose={() => setLocationPreview(null)}
        />
      )}

      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} title={chatMeta.title}>
        <div className="px-4 pb-6 space-y-1">
          <button
            onClick={() => { setMenuOpen(false); startAiCall(); }}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-tg-blue active:bg-tg-surface text-left font-medium"
          >
            <Bot className="w-5 h-5 text-tg-blue" />
            <span>AI Voice Call</span>
          </button>
          <button
            onClick={() => { setMenuOpen(false); router.push(`/profile/${chatMeta.peerId}`); }}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-tg-text active:bg-tg-surface text-left"
          >
            <User className="w-4 h-4 text-tg-blue" /><span>View Profile</span>
          </button>
          <button
            onClick={async () => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              setMenuOpen(false);
              useDialogsStore.getState().updateDialogMeta(chatMeta.id, { isMuted: nextMuted });
              if (isMTProtoConfigured()) {
                await toggleMuteRealChat(String(chatMeta.peerId || chatMeta.id), nextMuted, chatMeta.accessHash).catch(() => {});
              }
              toast(nextMuted ? 'Chat muted' : 'Notifications unmuted', 'info');
            }}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-tg-text active:bg-tg-surface text-left"
          >
            {muted ? <Bell className="w-4 h-4 text-tg-blue" /> : <BellOff className="w-4 h-4 text-tg-text-secondary" />}
            <span>{muted ? 'Unmute Notifications' : 'Mute Notifications'}</span>
          </button>
          <button
            onClick={() => { setMenuOpen(false); handleClearChat(); }}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-tg-red active:bg-tg-surface text-left"
          >
            <Trash2 className="w-4 h-4" /><span>Clear Chat</span>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={Boolean(forwardMsgIds?.length)} onClose={() => setForwardMsgIds(null)} title="Forward to...">
        <div className="max-h-72 overflow-y-auto px-4 pb-6 space-y-1">
          <button
            type="button"
            onClick={async () => {
              const ids = forwardMsgIds || [];
              const selected = messages.filter((m) => ids.includes(m.id));
              if (selected.length === 0) return;

              setForwardMsgIds(null);
              setSelectMode(false);
              setSelectedIds([]);
              toast('Downloading book from Telegram...', 'info');

              const addBook = useBooksStore.getState().addBook;
              for (const m of selected) {
                const fileName = m.media?.fileName || `Telegram_${m.id}.txt`;
                const cleanTitle = fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Forwarded Book';
                const isPdf = fileName.toLowerCase().endsWith('.pdf') || m.media?.mimeType === 'application/pdf';

                let pages: string[] = [];
                let coverDataUrl: string | undefined;
                let pdfBuffer: ArrayBuffer | undefined;

                if (m.media) {
                  try {
                    const url = await downloadMediaUrl(m.media);
                    if (url) {
                      const blob = await fetch(url).then((r) => r.blob());
                      if (isPdf) {
                        pdfBuffer = await blob.arrayBuffer();
                        const parsed = await parsePdfBook(blob);
                        pages = parsed.pages;
                        coverDataUrl = parsed.coverDataUrl;
                      } else {
                        const txt = await blob.text();
                        const words = txt.replace(/\r\n/g, '\n').trim().split(/\s+/);
                        let cur = '';
                        for (const w of words) {
                          if ((cur + ' ' + w).length > 900) {
                            pages.push(cur.trim());
                            cur = w;
                          } else {
                            cur += (cur ? ' ' : '') + w;
                          }
                        }
                        if (cur.trim()) pages.push(cur.trim());
                      }
                    }
                  } catch (err) {
                    toast(err instanceof Error ? err.message : 'PDF download/parse failed', 'error');
                  }
                }

                if (pages.length === 0) {
                  const rawText = m.text?.trim() || `${cleanTitle}\n\nForwarded from Telegram (${fileName}).`;
                  pages = [rawText];
                }

                const bookId = addBook({
                  title: cleanTitle,
                  author: isPdf ? 'PDF Book' : 'Telegram Saved',
                  fileName,
                  pages,
                  currentPage: 0,
                  coverDataUrl,
                  hasPdfBlob: Boolean(pdfBuffer),
                  uploadedToDrive: true,
                });
                if (pdfBuffer) {
                  await savePdfBytes(bookId, pdfBuffer);
                }
              }

              toast(`Added ${selected.length} book${selected.length > 1 ? 's' : ''} to My Book`, 'success');
              router.push('/books');
            }}
            className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl active:bg-tg-surface text-left"
          >
            <img src="/icons/books.jpg" alt="My Book" className="w-9 h-9 rounded-full object-cover shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-tg-text text-sm font-medium truncate">My Book</div>
              <div className="text-tg-text-hint text-[11px] truncate">Save &amp; read in 3D Book Hub</div>
            </div>
          </button>
          {dialogs.length === 0 && (
            <p className="text-tg-text-hint text-sm text-center py-6">No chats available</p>
          )}
          {dialogs.map((d) => {
            const isSaved = Boolean(d.isSavedMessages || (myUserId && d.peerId === myUserId));
            return (
              <button
                key={d.id}
                onClick={() => handleForwardTo(d.id, d.accessHash)}
                className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl active:bg-tg-surface text-left"
              >
                <Avatar
                  letters={d.avatarLetters}
                  color={d.avatarColor}
                  size="sm"
                  isSavedMessages={isSaved}
                  peerType={d.peerType}
                  peerId={d.peerId}
                  accessHash={d.accessHash}
                  hasPhoto={d.hasPhoto}
                  photoId={d.photoId}
                />
                <span className="text-tg-text text-sm font-medium truncate">
                  {isSaved ? 'Saved Messages' : d.title}
                </span>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
