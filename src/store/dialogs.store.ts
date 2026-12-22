import { create } from 'zustand';
import { createJSONStorage, persist, type PersistStorage, type StorageValue } from 'zustand/middleware';
import type { RealCallItem, RealContactItem } from '@/services/telegram.real';

export interface DialogMediaMeta {
  kind: 'photo' | 'voice' | 'video' | 'sticker' | 'document' | 'geo' | 'contact' | 'poll' | 'webpage';
  id: string;
  accessHash: string;
  fileReference?: number[];
  dcId?: number;
  thumbSize?: string;
  mimeType?: string;
  fileName?: string;
  size?: number;
  duration?: number;
  /** Optimistic outgoing state shown while the media is still uploading. */
  pending?: boolean;
  uploadProgress?: number;
  uploadError?: string;
}

export interface ChatPermissions {
  isBroadcast: boolean;
  isMegagroup: boolean;
  isCreator: boolean;
  isAdmin: boolean;
  isLeft: boolean;
  canSendMessages: boolean;
  canSendMedia: boolean;
  canSendStickers: boolean;
  canSendPolls: boolean;
  canPinMessages: boolean;
  canChangeInfo: boolean;
  canInviteUsers: boolean;
  restrictionReason?: string;
}

export interface NormalizedDialog {
  id: string;
  title: string;
  avatarColor: string;
  avatarLetters: string;
  lastMessage: string;
  lastMessageOut?: boolean;
  lastMessageRead?: boolean;
  lastMessageDate: number;
  unreadCount: number;
  isPinned: boolean;
  isMuted: boolean;
  isOnline: boolean;
  peerType: 'user' | 'chat' | 'channel';
  isForum?: boolean;
  peerId: number;
  accessHash?: string;
  readOutboxMaxId?: number;
  readInboxMaxId?: number;
  hasPhoto?: boolean;
  photoId?: string;
  dcId?: number;
  topMessageId?: number;
  isSavedMessages?: boolean;
  lastMessageMedia?: DialogMediaMeta;
  isBroadcast?: boolean;
  isMegagroup?: boolean;
  isCreator?: boolean;
  isAdmin?: boolean;
  isLeft?: boolean;
  permissions?: ChatPermissions;
  avatarUrl?: string;
  isAiChat?: boolean;
  aiPersonaId?: string;
}

interface DialogsState {
  dialogs: NormalizedDialog[];
  contacts: RealContactItem[];
  calls: RealCallItem[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  lastFetchedAt: number;
  setDialogs: (dialogs: NormalizedDialog[], hasMore?: boolean) => void;
  setContacts: (contacts: RealContactItem[]) => void;
  setCalls: (calls: RealCallItem[]) => void;
  appendDialogs: (dialogs: NormalizedDialog[], hasMore?: boolean) => void;
  mergeDialogs: (dialogs: NormalizedDialog[]) => void;
  setLoading: (v: boolean) => void;
  setLoadingMore: (v: boolean) => void;
  setHasMore: (v: boolean) => void;
  clearAll: () => void;
  updateUnread: (id: string, count: number) => void;
  updateLastMessage: (id: string, msg: string, date: number, out?: boolean, read?: boolean, media?: DialogMediaMeta) => void;
  updateDialogMeta: (id: string, patch: Partial<NormalizedDialog>) => void;
  upsertDialog: (dialog: NormalizedDialog) => void;
}

const AVATAR_COLORS = ['#FF6B6B','#4ECDC4','#45B7D1','#96CEB4','#FFEAA7','#DDA0DD','#98D8C8','#F7DC6F','#BB8FCE','#85C1E9'];

export function getAvatarColor(id: number) {
  return AVATAR_COLORS[Math.abs(id) % AVATAR_COLORS.length];
}

export function getInitials(name: string) {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
}

function sortDialogs(dialogs: NormalizedDialog[]): NormalizedDialog[] {
  return [...dialogs].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.lastMessageDate - a.lastMessageDate;
  });
}

function sameRefValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Compares every NormalizedDialog field so unchanged rows keep their object identity. */
function sameDialog(a: NormalizedDialog, b: NormalizedDialog): boolean {
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.avatarColor === b.avatarColor &&
    a.avatarLetters === b.avatarLetters &&
    a.lastMessage === b.lastMessage &&
    a.lastMessageOut === b.lastMessageOut &&
    a.lastMessageRead === b.lastMessageRead &&
    a.lastMessageDate === b.lastMessageDate &&
    a.unreadCount === b.unreadCount &&
    a.isPinned === b.isPinned &&
    a.isMuted === b.isMuted &&
    a.isOnline === b.isOnline &&
    a.peerType === b.peerType &&
    a.isForum === b.isForum &&
    a.peerId === b.peerId &&
    a.accessHash === b.accessHash &&
    a.readOutboxMaxId === b.readOutboxMaxId &&
    a.readInboxMaxId === b.readInboxMaxId &&
    a.hasPhoto === b.hasPhoto &&
    a.photoId === b.photoId &&
    a.dcId === b.dcId &&
    a.topMessageId === b.topMessageId &&
    a.isSavedMessages === b.isSavedMessages &&
    a.isBroadcast === b.isBroadcast &&
    a.isMegagroup === b.isMegagroup &&
    a.isCreator === b.isCreator &&
    a.isAdmin === b.isAdmin &&
    a.isLeft === b.isLeft &&
    a.avatarUrl === b.avatarUrl &&
    a.isAiChat === b.isAiChat &&
    a.aiPersonaId === b.aiPersonaId &&
    sameRefValue(a.lastMessageMedia, b.lastMessageMedia) &&
    sameRefValue(a.permissions, b.permissions)
  );
}

type PersistedDialogsState = Pick<DialogsState, 'dialogs' | 'contacts' | 'calls' | 'lastFetchedAt'>;

const DIALOGS_PERSIST_KEY = 'tg-dialogs-v2';
const PERSIST_FLUSH_DELAY_MS = 400;

const baseDialogsStorage = createJSONStorage<PersistedDialogsState>(() => localStorage);

let pendingPersist: { name: string; value: StorageValue<PersistedDialogsState> } | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let lastPersisted = '';

function flushDialogsPersist() {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!pendingPersist) return;
  const { name, value } = pendingPersist;
  pendingPersist = null;
  try {
    const serialized = JSON.stringify(value);
    if (serialized === lastPersisted) return;
    lastPersisted = serialized;
    localStorage.setItem(name, serialized);
  } catch {
    // storage full or unavailable — keep in-memory state
  }
}

const debouncedDialogsStorage: PersistStorage<PersistedDialogsState> = {
  getItem: (name) => baseDialogsStorage?.getItem(name) ?? null,
  setItem: (name, value) => {
    pendingPersist = { name, value };
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      flushDialogsPersist();
    }, PERSIST_FLUSH_DELAY_MS);
  },
  removeItem: (name) => {
    pendingPersist = null;
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    lastPersisted = '';
    void baseDialogsStorage?.removeItem(name);
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushDialogsPersist);
  window.addEventListener('beforeunload', flushDialogsPersist);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushDialogsPersist();
  });
}

export const useDialogsStore = create<DialogsState>()(
  persist(
    (set) => ({
      dialogs: [],
      contacts: [],
      calls: [],
      isLoading: false,
      isLoadingMore: false,
      hasMore: true,
      lastFetchedAt: 0,

      setDialogs: (dialogs, hasMore = true) => set({
        dialogs: sortDialogs(dialogs),
        hasMore,
        lastFetchedAt: Date.now(),
      }),
      setContacts: (contacts) => set({ contacts }),
      setCalls: (calls) => set({ calls }),
      clearAll: () => set({
        dialogs: [],
        contacts: [],
        calls: [],
        hasMore: true,
        lastFetchedAt: 0,
      }),

      appendDialogs: (more, hasMore = true) => set(s => {
        const existingIds = new Set(s.dialogs.map(d => d.id));
        const newItems = more.filter(m => !existingIds.has(m.id));
        return {
          dialogs: sortDialogs([...s.dialogs, ...newItems]),
          hasMore,
        };
      }),

      mergeDialogs: (fresh) => set(s => {
        const map = new Map(s.dialogs.map(d => [d.id, d]));
        let changed = false;
        for (const f of fresh) {
          const existing = map.get(f.id);
          if (!existing) {
            map.set(f.id, f);
            changed = true;
            continue;
          }
          if (sameDialog(existing, f)) continue;
          map.set(f.id, { ...existing, ...f });
          changed = true;
        }
        // Nothing new: keep the same array reference so subscribers don't re-render.
        if (!changed) return { lastFetchedAt: Date.now() };
        return {
          dialogs: sortDialogs([...map.values()]),
          lastFetchedAt: Date.now(),
        };
      }),

      setLoading: (isLoading) => set({ isLoading }),
      setLoadingMore: (isLoadingMore) => set({ isLoadingMore }),
      setHasMore: (hasMore) => set({ hasMore }),

      updateUnread: (id, count) => set(s => {
        const idx = s.dialogs.findIndex(d => d.id === id);
        if (idx === -1 || s.dialogs[idx].unreadCount === count) return s;
        const dialogs = [...s.dialogs];
        dialogs[idx] = { ...dialogs[idx], unreadCount: count };
        return { dialogs };
      }),

      updateLastMessage: (id, msg, date, out = true, read = false, media) => set(s => {
        const idx = s.dialogs.findIndex(d => d.id === id);
        if (idx === -1) return s;
        const d = s.dialogs[idx];
        const unchanged =
          d.lastMessage === msg &&
          d.lastMessageDate === date &&
          Boolean(d.lastMessageOut) === out &&
          Boolean(d.lastMessageRead) === read &&
          sameRefValue(d.lastMessageMedia, media);
        if (unchanged) return s;
        const dialogs = [...s.dialogs];
        dialogs[idx] = {
          ...d,
          lastMessage: msg,
          lastMessageDate: date,
          lastMessageOut: out,
          lastMessageRead: read,
          lastMessageMedia: media,
        };
        return { dialogs: sortDialogs(dialogs) };
      }),

      updateDialogMeta: (id, patch) => set(s => {
        const idx = s.dialogs.findIndex(d => d.id === id);
        if (idx === -1) return s;
        const d = s.dialogs[idx];
        const keys = Object.keys(patch) as Array<keyof NormalizedDialog>;
        if (keys.every(k => sameRefValue(d[k], patch[k]))) return s;
        const dialogs = [...s.dialogs];
        dialogs[idx] = { ...d, ...patch };
        return { dialogs };
      }),

      upsertDialog: (dialog) => set(s => {
        const idx = s.dialogs.findIndex(d => d.id === dialog.id);
        let updated: NormalizedDialog[];
        if (idx >= 0) {
          updated = [...s.dialogs];
          updated[idx] = { ...updated[idx], ...dialog };
        } else {
          updated = [dialog, ...s.dialogs];
        }
        return { dialogs: sortDialogs(updated) };
      }),
    }),
    {
      name: DIALOGS_PERSIST_KEY,
      storage: debouncedDialogsStorage,
      partialize: (s) => ({
        dialogs: s.dialogs,
        contacts: s.contacts,
        calls: s.calls,
        lastFetchedAt: s.lastFetchedAt,
      }),
    }
  )
);
