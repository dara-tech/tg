import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AutoChatStatus = 'saved' | 'active' | 'sent' | 'stopped';

export interface AutoChatTarget {
  id: string; // dialog id, e.g. u_123 / c_456 / g_789
  title: string;
  peerType: 'user' | 'chat' | 'channel';
  peerId: number;
  accessHash?: string;
  hasPhoto?: boolean;
  photoId?: string;
  dcId?: number;
  avatarLetters?: string;
  avatarColor?: string;
  isSavedMessages?: boolean;
}

export interface AutoChatSchedule {
  id: string;
  target: AutoChatTarget;
  topic: string;
  tone: string;
  message: string;
  scheduledAt: number; // epoch ms
  status: AutoChatStatus;
  createdAt: number;
  sentAt?: number;
  lastError?: string;
}

export const AUTO_CHAT_TONES = ['Friendly', 'Warm', 'Professional', 'Short', 'Playful'];

function uid() {
  return `ac-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface AutoChatState {
  schedules: AutoChatSchedule[];
  addSchedule: (input: {
    target: AutoChatTarget;
    topic: string;
    tone: string;
    message: string;
    scheduledAt: number;
    status?: AutoChatStatus;
  }) => AutoChatSchedule;
  updateSchedule: (
    id: string,
    patch: Partial<
      Pick<
        AutoChatSchedule,
        'target' | 'topic' | 'tone' | 'message' | 'scheduledAt' | 'status' | 'sentAt' | 'lastError'
      >
    >
  ) => void;
  removeSchedule: (id: string) => void;
}

export const useAutoChatStore = create<AutoChatState>()(
  persist(
    (set) => ({
      schedules: [],

      addSchedule: ({ target, topic, tone, message, scheduledAt, status }) => {
        const schedule: AutoChatSchedule = {
          id: uid(),
          target,
          topic: topic.trim(),
          tone,
          message: message.trim(),
          scheduledAt,
          status: status ?? 'saved',
          createdAt: Date.now(),
        };
        set((s) => ({ schedules: [schedule, ...s.schedules] }));
        return schedule;
      },

      updateSchedule: (id, patch) =>
        set((s) => ({
          schedules: s.schedules.map((x) => (x.id === id ? { ...x, ...patch } : x)),
        })),

      removeSchedule: (id) =>
        set((s) => ({ schedules: s.schedules.filter((x) => x.id !== id) })),
    }),
    { name: 'tg-autochat-v1' }
  )
);
