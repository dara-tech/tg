import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { toDateKey } from './habitSaving.store';

export interface RelapseLog {
  date: string;
  trigger?: string;
}

export type ReleaseEventType = 'intimacy' | 'relapse';

export interface ReleaseEvent {
  id: string;
  type: ReleaseEventType;
  date: string; // YYYY-MM-DD
  at: number;
  day: number; // streak length at the time of logging
  brokeStreak: boolean;
  trigger?: string;
  partner?: string;
  photo?: string;
  prevStartDate?: number;
}

interface RetentionState {
  startDate: number | null;
  bestStreakDays: number;
  checkIns: string[]; // YYYY-MM-DD
  relapses: RelapseLog[];
  releaseEvents: ReleaseEvent[];
  hardMode: boolean;
  urgePlan: string | null;
  sosShieldUntil: number | null;
  startStreak: () => void;
  checkInToday: () => void;
  resetStreak: (trigger?: string) => void;
  restoreFromRelapse: (id: string) => void;
  logIntimacy: (meta?: { partner?: string; photo?: string }) => void;
  updateReleaseEvent: (id: string, meta: { partner?: string; photo?: string }) => void;
  deleteReleaseEvent: (id: string) => void;
  setHardMode: (on: boolean) => void;
  setRestartPlan: (plan: string | null, sosShield: boolean) => void;
}

const MAX_RELEASE_EVENTS = 50;
const SOS_SHIELD_MS = 72 * 60 * 60 * 1000;

export function getRetentionDays(startDate: number | null): number {
  if (!startDate) return 0;
  const diff = Date.now() - startDate;
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

export function getRetentionHours(startDate: number | null): number {
  if (!startDate) return 0;
  const diff = Date.now() - startDate;
  return Math.max(0, Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));
}

export function getNextMilestone(days: number): number {
  if (days < 7) return 7;
  if (days < 14) return 14;
  if (days < 30) return 30;
  if (days < 60) return 60;
  if (days < 90) return 90;
  return Math.ceil((days + 1) / 30) * 30;
}

export function getRelapseRestorePoint(ev: ReleaseEvent | null | undefined): number | null {
  if (!ev || ev.type !== 'relapse') return null;
  if (ev.prevStartDate != null) return ev.prevStartDate;
  // Relapses logged before prevStartDate existed: derive the previous streak start
  // from the recorded day count and the moment the relapse was logged.
  if (!Number.isFinite(ev.day) || ev.day <= 0) return null;
  const anchor = Number.isFinite(ev.at) ? ev.at : Date.parse(`${ev.date}T12:00:00`);
  if (!Number.isFinite(anchor)) return null;
  return anchor - ev.day * 86400000;
}

export const useRetentionStore = create<RetentionState>()(
  persist(
    (set, get) => ({
      startDate: null,
      bestStreakDays: 0,
      checkIns: [],
      relapses: [],
      releaseEvents: [],
      hardMode: false,
      urgePlan: null,
      sosShieldUntil: null,
      startStreak: () => {
        const todayKey = toDateKey(new Date());
        set((s) => ({
          startDate: Date.now(),
          checkIns: s.checkIns.includes(todayKey) ? s.checkIns : [todayKey, ...s.checkIns],
        }));
      },
      checkInToday: () => {
        const todayKey = toDateKey(new Date());
        const { startDate, bestStreakDays } = get();
        const currentDays = getRetentionDays(startDate);
        set((s) => ({
          startDate: s.startDate ?? Date.now(),
          bestStreakDays: Math.max(bestStreakDays, currentDays),
          checkIns: s.checkIns.includes(todayKey) ? s.checkIns : [todayKey, ...s.checkIns],
        }));
      },
      resetStreak: (trigger) => {
        const { startDate, bestStreakDays } = get();
        const currentDays = getRetentionDays(startDate);
        const now = Date.now();
        const todayKey = toDateKey(new Date(now));
        const event: ReleaseEvent = {
          id: `rel-${now}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'relapse',
          date: todayKey,
          at: now,
          day: currentDays,
          brokeStreak: true,
          trigger,
          prevStartDate: startDate ?? undefined,
        };
        set((s) => ({
          startDate: now,
          bestStreakDays: Math.max(bestStreakDays, currentDays),
          relapses: [{ date: todayKey, trigger }, ...s.relapses.slice(0, 29)],
          releaseEvents: [event, ...s.releaseEvents].slice(0, MAX_RELEASE_EVENTS),
        }));
      },
      restoreFromRelapse: (id) =>
        set((s) => {
          const ev = s.releaseEvents.find((e) => e.id === id);
          const prevStart = getRelapseRestorePoint(ev);
          if (!ev || prevStart == null) return s;
          return {
            startDate: prevStart,
            relapses:
              s.relapses.length > 0 && s.relapses[0].date === ev.date
                ? s.relapses.slice(1)
                : s.relapses,
            releaseEvents: s.releaseEvents.filter((e) => e.id !== id),
          };
        }),
      logIntimacy: (meta) => {
        const { startDate, bestStreakDays, hardMode } = get();
        const currentDays = getRetentionDays(startDate);
        const now = Date.now();
        const breaks = hardMode && !!startDate;
        const event: ReleaseEvent = {
          id: `rel-${now}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'intimacy',
          date: toDateKey(new Date(now)),
          at: now,
          day: currentDays,
          brokeStreak: breaks,
          partner: meta?.partner?.trim() || undefined,
          photo: meta?.photo || undefined,
        };
        set((s) => ({
          startDate: breaks ? now : s.startDate,
          bestStreakDays: Math.max(bestStreakDays, currentDays),
          releaseEvents: [event, ...s.releaseEvents].slice(0, MAX_RELEASE_EVENTS),
        }));
      },
      updateReleaseEvent: (id, meta) =>
        set((s) => ({
          releaseEvents: s.releaseEvents.map((e) =>
            e.id === id
              ? { ...e, partner: meta.partner?.trim() || undefined, photo: meta.photo || undefined }
              : e
          ),
        })),
      deleteReleaseEvent: (id) =>
        set((s) => ({
          releaseEvents: s.releaseEvents.filter((e) => e.id !== id),
        })),
      setHardMode: (on) => set({ hardMode: on }),
      setRestartPlan: (plan, sosShield) =>
        set({
          urgePlan: plan,
          sosShieldUntil: plan && sosShield ? Date.now() + SOS_SHIELD_MS : null,
        }),
    }),
    {
      name: 'tg-retention',
    }
  )
);
