import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { toDateKey } from './habitSaving.store';
import { deleteRetentionPhoto, getAllRetentionPhotos, putRetentionPhoto } from './retentionPhotos';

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
  hasPhoto?: boolean;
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

type PersistedReleaseEvent = Omit<ReleaseEvent, 'photo'>;

type PersistedRetentionState = {
  startDate: number | null;
  bestStreakDays: number;
  checkIns: string[];
  relapses: RelapseLog[];
  releaseEvents: PersistedReleaseEvent[];
  hardMode: boolean;
  urgePlan: string | null;
  sosShieldUntil: number | null;
};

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

const quotaSafeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
      return;
    } catch (error) {
      // WebKit counts the old value until the replacement is committed, so a growing
      // write can fail at the quota ceiling even when it would fit. Free the key first.
      let previous: string | null = null;
      try {
        previous = localStorage.getItem(name);
      } catch {}
      if (previous === null) throw error;
      try {
        localStorage.removeItem(name);
        localStorage.setItem(name, value);
      } catch {
        try {
          localStorage.setItem(name, previous);
        } catch {}
        throw error;
      }
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {}
  },
};

const retentionStorage = createJSONStorage<PersistedRetentionState>(() => quotaSafeLocalStorage);

export const useRetentionStore = create<RetentionState>()(
  persist(
    (set, get) => {
      // Zustand persist applies the in-memory update before writing to storage, so a
      // quota failure would leave UI state that vanishes on the next launch. Revert it.
      const commit = (updater: (s: RetentionState) => Partial<RetentionState>) => {
        const previous = get();
        try {
          set(updater);
        } catch (error) {
          try {
            set({
              startDate: previous.startDate,
              bestStreakDays: previous.bestStreakDays,
              checkIns: previous.checkIns,
              relapses: previous.relapses,
              releaseEvents: previous.releaseEvents,
              hardMode: previous.hardMode,
              urgePlan: previous.urgePlan,
              sosShieldUntil: previous.sosShieldUntil,
            });
          } catch {}
          throw error;
        }
      };

      return {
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
          commit((s) => ({
            startDate: Date.now(),
            checkIns: s.checkIns.includes(todayKey) ? s.checkIns : [todayKey, ...s.checkIns],
          }));
        },
        checkInToday: () => {
          const todayKey = toDateKey(new Date());
          const { startDate, bestStreakDays } = get();
          const currentDays = getRetentionDays(startDate);
          commit((s) => ({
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
          commit((s) => ({
            startDate: now,
            bestStreakDays: Math.max(bestStreakDays, currentDays),
            relapses: [{ date: todayKey, trigger }, ...s.relapses.slice(0, 29)],
            releaseEvents: [event, ...s.releaseEvents].slice(0, MAX_RELEASE_EVENTS),
          }));
        },
        restoreFromRelapse: (id) => {
          const ev = get().releaseEvents.find((e) => e.id === id);
          const prevStart = getRelapseRestorePoint(ev);
          if (!ev || prevStart == null) return;
          commit((s) => ({
            startDate: prevStart,
            relapses:
              s.relapses.length > 0 && s.relapses[0].date === ev.date
                ? s.relapses.slice(1)
                : s.relapses,
            releaseEvents: s.releaseEvents.filter((e) => e.id !== id),
          }));
        },
        logIntimacy: (meta) => {
          const { startDate, bestStreakDays, hardMode } = get();
          const currentDays = getRetentionDays(startDate);
          const now = Date.now();
          const breaks = hardMode && !!startDate;
          const photo = meta?.photo || undefined;
          const event: ReleaseEvent = {
            id: `rel-${now}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'intimacy',
            date: toDateKey(new Date(now)),
            at: now,
            day: currentDays,
            brokeStreak: breaks,
            partner: meta?.partner?.trim() || undefined,
            photo,
            hasPhoto: !!photo,
          };
          commit((s) => ({
            startDate: breaks ? now : s.startDate,
            bestStreakDays: Math.max(bestStreakDays, currentDays),
            releaseEvents: [event, ...s.releaseEvents].slice(0, MAX_RELEASE_EVENTS),
          }));
          if (photo) void putRetentionPhoto(event.id, photo).catch(() => {});
        },
        updateReleaseEvent: (id, meta) => {
          const photo = meta.photo || undefined;
          commit((s) => ({
            releaseEvents: s.releaseEvents.map((e) =>
              e.id === id
                ? {
                    ...e,
                    partner: meta.partner?.trim() || undefined,
                    photo,
                    hasPhoto: !!photo,
                  }
                : e
            ),
          }));
          if (photo) void putRetentionPhoto(id, photo).catch(() => {});
          else void deleteRetentionPhoto(id).catch(() => {});
        },
        deleteReleaseEvent: (id) => {
          commit((s) => ({
            releaseEvents: s.releaseEvents.filter((e) => e.id !== id),
          }));
          void deleteRetentionPhoto(id).catch(() => {});
        },
        setHardMode: (on) => commit(() => ({ hardMode: on })),
        setRestartPlan: (plan, sosShield) =>
          commit(() => ({
            urgePlan: plan,
            sosShieldUntil: plan && sosShield ? Date.now() + SOS_SHIELD_MS : null,
          })),
      };
    },
    {
      name: 'tg-retention',
      storage: retentionStorage,
      partialize: (s) => ({
        startDate: s.startDate,
        bestStreakDays: s.bestStreakDays,
        checkIns: s.checkIns,
        relapses: s.relapses,
        hardMode: s.hardMode,
        urgePlan: s.urgePlan,
        sosShieldUntil: s.sosShieldUntil,
        releaseEvents: s.releaseEvents.map((e) => {
          const { photo, ...rest } = e;
          const persisted: PersistedReleaseEvent = { ...rest, hasPhoto: !!(photo || e.hasPhoto) };
          if (!persisted.hasPhoto) delete persisted.hasPhoto;
          return persisted;
        }),
      }),
    }
  )
);

async function migrateInlinePhotos() {
  const inline = useRetentionStore.getState().releaseEvents.filter((e) => e.photo);
  if (inline.length === 0) return;
  await Promise.all(inline.map((e) => putRetentionPhoto(e.id, e.photo as string)));
  // Re-setting the same events triggers a persist write; partialize strips the photo
  // data URLs so the localStorage snapshot shrinks immediately.
  try {
    useRetentionStore.setState((s) => ({
      releaseEvents: s.releaseEvents.map((e) => (e.photo ? { ...e, hasPhoto: true } : e)),
    }));
  } catch {
    // Photos are already safe in IndexedDB; the compact snapshot will be written on the next change.
  }
}

async function hydrateStoredPhotos() {
  const missing = useRetentionStore.getState().releaseEvents.some((e) => e.hasPhoto && !e.photo);
  if (!missing) return;
  const photos = await getAllRetentionPhotos();
  useRetentionStore.setState((s) => ({
    releaseEvents: s.releaseEvents.map((e) =>
      !e.photo && e.hasPhoto && photos[e.id] ? { ...e, photo: photos[e.id] } : e
    ),
  }));
}

let photosReady: Promise<void> | null = null;

export function ensureRetentionPhotosLoaded(): Promise<void> {
  if (!photosReady) {
    photosReady = (async () => {
      try {
        await migrateInlinePhotos();
        await hydrateStoredPhotos();
      } catch {
        // IndexedDB unavailable — keep whatever is currently in memory.
      }
    })();
  }
  return photosReady;
}

if (typeof window !== 'undefined') {
  void ensureRetentionPhotosLoaded();
}
