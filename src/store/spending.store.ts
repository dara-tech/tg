import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type SpendingCategory =
  | 'food'
  | 'transport'
  | 'shopping'
  | 'bills'
  | 'rent'
  | 'entertainment'
  | 'health'
  | 'other';

export interface SpendingItem {
  id: string;
  title: string;
  amount: number;
  currency: 'USD' | 'KHR';
  category: SpendingCategory;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

interface SpendingState {
  items: SpendingItem[];
  monthlyBudgetUSD: number;
  setMonthlyBudgetUSD: (amount: number) => void;
  addSpending: (item: Omit<SpendingItem, 'id' | 'createdAt'>) => void;
  deleteSpending: (id: string) => void;
}

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const useSpendingStore = create<SpendingState>()(
  persist(
    (set) => ({
      items: [],
      monthlyBudgetUSD: 500,
      setMonthlyBudgetUSD: (amount) =>
        set({ monthlyBudgetUSD: Math.max(0, Number.isFinite(amount) ? amount : 0) }),
      addSpending: (item) =>
        set((s) => ({
          items: [
            {
              ...item,
              id: makeId(),
              createdAt: new Date().toISOString(),
            },
            ...s.items,
          ],
        })),
      deleteSpending: (id) =>
        set((s) => ({
          items: s.items.filter((x) => x.id !== id),
        })),
    }),
    {
      name: 'tg-monthly-spending',
    }
  )
);
