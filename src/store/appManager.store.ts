import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AppManagerState {
  disabledApps: string[];
  customIcons: Record<string, string>;
  toggleApp: (id: string) => void;
  setAppIcon: (id: string, iconUrl: string) => void;
  resetAppIcon: (id: string) => void;
}

export const useAppManagerStore = create<AppManagerState>()(
  persist(
    (set) => ({
      disabledApps: [],
      customIcons: {},
      toggleApp: (id) =>
        set((s) => ({
          disabledApps: s.disabledApps.includes(id)
            ? s.disabledApps.filter((x) => x !== id)
            : [...s.disabledApps, id],
        })),
      setAppIcon: (id, iconUrl) =>
        set((s) => ({
          customIcons: { ...s.customIcons, [id]: iconUrl },
        })),
      resetAppIcon: (id) =>
        set((s) => {
          const next = { ...s.customIcons };
          delete next[id];
          return { customIcons: next };
        }),
    }),
    {
      name: 'tg-app-manager',
    }
  )
);
