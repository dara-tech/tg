import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AutoChatStatus = 'saved' | 'active' | 'sent' | 'stopped';

export type AutoChatRepeat = 'once' | 'daily' | '2h' | '3h' | '4h' | '6h';

export const AUTO_CHAT_REPEATS: Array<{ id: AutoChatRepeat; label: string; hint: string }> = [
  { id: 'once', label: 'Once', hint: '' },
  { id: 'daily', label: 'Daily', hint: 'Sends every day at this time until you stop it.' },
  { id: '2h', label: 'Every 2h', hint: 'Sends every 2 hours, all day, until you stop it.' },
  { id: '3h', label: 'Every 3h', hint: 'Sends every 3 hours, all day, until you stop it.' },
  { id: '4h', label: 'Every 4h', hint: 'Sends every 4 hours, all day, until you stop it.' },
  { id: '6h', label: 'Every 6h', hint: 'Sends every 6 hours, all day, until you stop it.' },
];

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
  targets: AutoChatTarget[];
  topic: string;
  tone: string;
  message: string;
  scheduledAt: number; // next send, epoch ms
  repeat: AutoChatRepeat;
  status: AutoChatStatus;
  createdAt: number;
  sentAt?: number;
  lastSentAt?: number;
  lastError?: string;
}

export const AUTO_CHAT_TONES = ['Friendly', 'Warm', 'Professional', 'Short', 'Playful'];

export interface AutoChatTemplate {
  id: string;
  name: string;
  tone: string;
  message: string;
  createdAt: number;
}

function uid() {
  return `ac-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function templateUid() {
  return `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface AutoChatState {
  schedules: AutoChatSchedule[];
  templates: AutoChatTemplate[];
  addSchedule: (input: {
    targets: AutoChatTarget[];
    topic: string;
    tone: string;
    message: string;
    scheduledAt: number;
    repeat: AutoChatRepeat;
    status?: AutoChatStatus;
  }) => AutoChatSchedule;
  updateSchedule: (
    id: string,
    patch: Partial<
      Pick<
        AutoChatSchedule,
        | 'targets'
        | 'topic'
        | 'tone'
        | 'message'
        | 'scheduledAt'
        | 'repeat'
        | 'status'
        | 'sentAt'
        | 'lastSentAt'
        | 'lastError'
      >
    >
  ) => void;
  removeSchedule: (id: string) => void;
  addTemplate: (input: { name: string; tone: string; message: string }) => AutoChatTemplate;
  removeTemplate: (id: string) => void;
}

export const useAutoChatStore = create<AutoChatState>()(
  persist(
    (set) => ({
      schedules: [],
      templates: [],

      addSchedule: ({ targets, topic, tone, message, scheduledAt, repeat, status }) => {
        const schedule: AutoChatSchedule = {
          id: uid(),
          targets,
          topic: topic.trim(),
          tone,
          message: message.trim(),
          scheduledAt,
          repeat,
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

      addTemplate: ({ name, tone, message }) => {
        const template: AutoChatTemplate = {
          id: templateUid(),
          name: name.trim() || 'My template',
          tone,
          message: message.trim(),
          createdAt: Date.now(),
        };
        set((s) => ({ templates: [template, ...(s.templates ?? [])] }));
        return template;
      },

      removeTemplate: (id) =>
        set((s) => ({ templates: (s.templates ?? []).filter((x) => x.id !== id) })),
    }),
    {
      name: 'tg-autochat-v1',
      version: 3,
      migrate: (persisted) => {
        const state = persisted as {
          schedules?: Array<AutoChatSchedule & { target?: AutoChatTarget }>;
          templates?: AutoChatTemplate[];
        };
        if (!state) return persisted as AutoChatState;
        const templates = Array.isArray(state.templates) ? state.templates : [];
        if (!state.schedules) {
          return { ...state, schedules: [], templates } as unknown as AutoChatState;
        }
        // v2 is one message per chat, so split legacy multi-target schedules
        // into one row per recipient so the list can group them.
        const schedules: AutoChatSchedule[] = [];
        state.schedules.forEach((s) => {
          const targets = s.targets ?? (s.target ? [s.target] : []);
          const base = { ...s, repeat: s.repeat ?? 'once' };
          if (targets.length <= 1) {
            schedules.push({ ...base, targets });
            return;
          }
          targets.forEach((target, i) => {
            schedules.push({
              ...base,
              id: i === 0 ? s.id : `${s.id}-t${i + 1}`,
              targets: [target],
            });
          });
        });
        return { ...state, schedules, templates } as AutoChatState;
      },
    }
  )
);
