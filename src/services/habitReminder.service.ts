import { LocalNotifications } from '@capacitor/local-notifications';
import { useHabitSavingStore } from '@/store/habitSaving.store';
import { buildHabitReminderPlan, HABIT_REMINDER_MAX_SCHEDULED } from './habitReminderPlan';

// Reserved pending-notification ID range so habit reminders never collide with chat notifications
// and deleted habits' leftovers can be cleaned up on every sync.
const HABIT_NOTIF_ID_MIN = 1_000_000;
const HABIT_NOTIF_ID_MAX = HABIT_NOTIF_ID_MIN + HABIT_REMINDER_MAX_SCHEDULED - 1;

export type HabitReminderPermission = 'granted' | 'denied' | 'unavailable';

export interface HabitReminderSyncResult {
  scheduled: number;
  cancelled: number;
}

export async function requestHabitReminderPermission(): Promise<HabitReminderPermission> {
  try {
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    return permission.display === 'granted' ? 'granted' : 'denied';
  } catch (err) {
    console.warn('[Habit Reminders] Notification permission unavailable:', err);
    return 'unavailable';
  }
}

let syncChain: Promise<unknown> = Promise.resolve();

export function syncHabitReminders(now: Date = new Date()): Promise<HabitReminderSyncResult> {
  const task = syncChain.then(
    () => runHabitReminderSync(now),
    () => runHabitReminderSync(now)
  );
  syncChain = task.catch(() => undefined);
  return task;
}

async function runHabitReminderSync(now: Date): Promise<HabitReminderSyncResult> {
  const habits = useHabitSavingStore.getState().habits;
  const plan = buildHabitReminderPlan(habits, now).filter(
    (item) => item.at.getTime() > now.getTime() + 500
  );

  try {
    const pending = await LocalNotifications.getPending();
    const stale = pending.notifications
      .filter((n) => n.id >= HABIT_NOTIF_ID_MIN && n.id <= HABIT_NOTIF_ID_MAX)
      .map((n) => ({ id: n.id }));
    if (stale.length > 0) {
      await LocalNotifications.cancel({ notifications: stale });
    }
    if (plan.length === 0) {
      return { scheduled: 0, cancelled: stale.length };
    }

    const permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      return { scheduled: 0, cancelled: stale.length };
    }

    await LocalNotifications.schedule({
      notifications: plan.map((item, index) => ({
        id: HABIT_NOTIF_ID_MIN + index,
        title: item.title,
        body: item.body,
        sound: 'default',
        schedule: {
          at: item.at,
          allowWhileIdle: true,
        },
        extra: {
          habitReminder: true,
          habitId: item.habitId,
          habitReminderKind: item.kind,
        },
      })),
    });

    return { scheduled: plan.length, cancelled: stale.length };
  } catch (err) {
    console.warn('[Habit Reminders] Sync skipped:', err);
    return { scheduled: 0, cancelled: 0 };
  }
}

export function startHabitReminderSync(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};

  let timer: number | null = null;
  const syncSoon = (delay = 250) => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      void syncHabitReminders();
    }, delay);
  };
  const onResume = () => {
    if (document.visibilityState === 'hidden') return;
    syncSoon(0);
  };

  void syncHabitReminders();

  const unsubscribe = useHabitSavingStore.subscribe((state, prev) => {
    if (state.habits !== prev.habits) syncSoon();
  });

  document.addEventListener('visibilitychange', onResume);
  window.addEventListener('focus', onResume);
  window.addEventListener('pageshow', onResume);

  return () => {
    unsubscribe();
    if (timer !== null) window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onResume);
    window.removeEventListener('focus', onResume);
    window.removeEventListener('pageshow', onResume);
  };
}
