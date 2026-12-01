import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { toDateKey } from './habitSaving.store';

export interface RelapseLog {
  date: string;
  trigger?: string;
}

interface RetentionState {
  startDate: number | null;
  bestStreakDays: number;
  checkIns: string[]; // YYYY-MM-DD
  relapses: RelapseLog[];
  startStreak: () => void;
  checkInToday: () => void;
  resetStreak: (trigger?: string) => void;
}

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

export const useRetentionStore = create<RetentionState>()(
  persist(
    (set, get) => ({
      startDate: null,
      bestStreakDays: 0,
      checkIns: [],
      relapses: [],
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
        const todayKey = toDateKey(new Date());
        set((s) => ({
          startDate: Date.now(),
          bestStreakDays: Math.max(bestStreakDays, currentDays),
          relapses: [{ date: todayKey, trigger }, ...s.relapses.slice(0, 29)],
        }));
      },
    }),
    {
      name: 'tg-retention',
    }
  )
);
