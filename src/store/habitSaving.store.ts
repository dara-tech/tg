import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type HabitFrequency = 'daily' | 'weekdays';

export interface HabitReminder {
  time: string; // HH:MM (24h)
  followUp: boolean;
}

export interface HabitItem {
  id: string;
  title: string;
  frequency: HabitFrequency;
  completedDates: string[]; // YYYY-MM-DD
  createdAt: number;
  aiSuggested?: boolean;
  reminder?: HabitReminder;
}

export interface SavingDeposit {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  note?: string;
}

export interface SavingGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  monthlyAmount?: number;
  deposits: SavingDeposit[];
  createdAt: number;
}

interface HabitSavingState {
  habits: HabitItem[];
  savingGoals: SavingGoal[];
  addHabit: (title: string, frequency?: HabitFrequency) => void;
  addHabits: (items: Array<{ title: string; frequency?: HabitFrequency; aiSuggested?: boolean }>) => void;
  toggleHabitDate: (habitId: string, dateKey: string) => void;
  setHabitReminder: (habitId: string, reminder: HabitReminder) => void;
  removeHabitReminder: (habitId: string) => void;
  deleteHabit: (habitId: string) => void;
  addSavingGoal: (title: string, targetAmount: number, targetDate: string, monthlyAmount?: number) => void;
  updateSavingGoal: (
    id: string,
    updates: Partial<Pick<SavingGoal, 'title' | 'targetAmount' | 'targetDate' | 'monthlyAmount'>>
  ) => void;
  addDeposit: (goalId: string, amount: number, dateKey: string, note?: string) => void;
  withdrawFromGoal: (goalId: string, amount: number, dateKey: string, note?: string) => void;
  deleteSavingGoal: (goalId: string) => void;
}

export function toDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getHabitRecentDays(
  completedDates: string[],
  days = 7,
  now: Date = new Date()
): boolean[] {
  const set = new Set(completedDates);
  const out: boolean[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    out.push(set.has(toDateKey(d)));
  }
  return out;
}

export function getDailySavingTarget(goal: SavingGoal): number {
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  if (remaining <= 0) return 0;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(`${goal.targetDate}T00:00:00`);
  const diffDays = Math.max(1, Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
  return Math.ceil((remaining / diffDays) * 100) / 100;
}

export const useHabitSavingStore = create<HabitSavingState>()(
  persist(
    (set) => ({
      habits: [],
      savingGoals: [],
      addHabit: (title, frequency = 'daily') =>
        set((s) => ({
          habits: [
            {
              id: `habit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: title.trim(),
              frequency,
              completedDates: [],
              createdAt: Date.now(),
            },
            ...s.habits,
          ],
        })),
      addHabits: (items) =>
        set((s) => {
          const now = Date.now();
          const created = items
            .map((item) => ({ ...item, title: item.title.trim() }))
            .filter((item) => item.title.length > 0)
            .map((item, i) => ({
              id: `habit-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
              title: item.title,
              frequency: item.frequency === 'weekdays' ? ('weekdays' as const) : ('daily' as const),
              completedDates: [],
              createdAt: now,
              ...(item.aiSuggested ? { aiSuggested: true } : {}),
            }));
          if (!created.length) return {};
          return { habits: [...created, ...s.habits] };
        }),
      toggleHabitDate: (habitId, dateKey) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== habitId) return h;
            const exists = h.completedDates.includes(dateKey);
            return {
              ...h,
              completedDates: exists
                ? h.completedDates.filter((d) => d !== dateKey)
                : [...h.completedDates, dateKey],
            };
          }),
        })),
      setHabitReminder: (habitId, reminder) =>
        set((s) => ({
          habits: s.habits.map((h) =>
            h.id === habitId
              ? { ...h, reminder: { time: reminder.time, followUp: Boolean(reminder.followUp) } }
              : h
          ),
        })),
      removeHabitReminder: (habitId) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== habitId || !h.reminder) return h;
            const next = { ...h };
            delete next.reminder;
            return next;
          }),
        })),
      deleteHabit: (habitId) =>
        set((s) => ({
          habits: s.habits.filter((h) => h.id !== habitId),
        })),
      addSavingGoal: (title, targetAmount, targetDate, monthlyAmount) =>
        set((s) => ({
          savingGoals: [
            {
              id: `goal-${Date.now()}`,
              title: title.trim(),
              targetAmount: Math.max(1, targetAmount),
              currentAmount: 0,
              targetDate,
              monthlyAmount: monthlyAmount && monthlyAmount > 0 ? monthlyAmount : undefined,
              deposits: [],
              createdAt: Date.now(),
            },
            ...s.savingGoals,
          ],
        })),
      updateSavingGoal: (id, updates) =>
        set((s) => ({
          savingGoals: s.savingGoals.map((g) => (g.id === id ? { ...g, ...updates } : g)),
        })),
      addDeposit: (goalId, amount, dateKey, note) =>
        set((s) => ({
          savingGoals: s.savingGoals.map((g) => {
            if (g.id !== goalId || amount <= 0) return g;
            const deposit: SavingDeposit = {
              id: `dep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              date: dateKey,
              amount,
              note,
            };
            return {
              ...g,
              currentAmount: Math.round((g.currentAmount + amount) * 100) / 100,
              deposits: [deposit, ...g.deposits],
            };
          }),
        })),
      withdrawFromGoal: (goalId, amount, dateKey, note) =>
        set((s) => ({
          savingGoals: s.savingGoals.map((g) => {
            if (g.id !== goalId || amount <= 0) return g;
            const nextAmount = Math.max(0, Math.round((g.currentAmount - amount) * 100) / 100);
            const withdrawal: SavingDeposit = {
              id: `wd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              date: dateKey,
              amount: -amount,
              note,
            };
            return {
              ...g,
              currentAmount: nextAmount,
              deposits: [withdrawal, ...g.deposits],
            };
          }),
        })),
      deleteSavingGoal: (goalId) =>
        set((s) => ({
          savingGoals: s.savingGoals.filter((g) => g.id !== goalId),
        })),
    }),
    {
      name: 'tg-habit-saving',
    }
  )
);
