import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  buildSeedEntries,
  cleanEntry,
  defaultMonthKey,
  type TimesheetEntry,
} from '@/features/timesheet/timesheetData';

interface TimesheetState {
  entries: Record<string, TimesheetEntry>;
  month: string;
  setMonth: (month: string) => void;
  saveEntry: (iso: string, entry: TimesheetEntry, keepEmpty?: boolean) => void;
}

export const useTimesheetStore = create<TimesheetState>()(
  persist(
    (set) => ({
      entries: buildSeedEntries(),
      month: defaultMonthKey(),

      setMonth: (month) => set({ month }),

      saveEntry: (iso, entry, keepEmpty) =>
        set((s) => {
          const clean = cleanEntry(entry);
          if (entry.calOff && !clean.act) clean.calOff = true;
          const next = { ...s.entries };
          if (!clean.loc && !clean.pd && !clean.act && !clean.just && !clean.calOff && !keepEmpty) {
            delete next[iso];
          } else {
            next[iso] = clean;
          }
          return { entries: next };
        }),
    }),
    {
      name: 'tg-timesheet-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ entries: s.entries, month: s.month }),
    }
  )
);
