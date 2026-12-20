export type HabitReminderFrequency = 'daily' | 'weekdays';

export type HabitReminderKind = 'remind' | 'nudge';

export interface HabitReminderSource {
  id: string;
  title: string;
  frequency: HabitReminderFrequency;
  completedDates: string[];
  reminder?: { time: string; followUp?: boolean };
}

export interface HabitReminderPlanItem {
  habitId: string;
  habitTitle: string;
  kind: HabitReminderKind;
  at: Date;
  title: string;
  body: string;
}

// iOS keeps at most 64 pending local notifications per app, so leave headroom for other notifications.
export const HABIT_REMINDER_MAX_SCHEDULED = 60;

// Keep below the 24.8-day setTimeout ceiling used by the web implementation of the notifications plugin.
export const HABIT_REMINDER_HORIZON_DAYS = 21;

export const NUDGE_DELAY_MINUTES = 30;

export function parseHabitTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatHabitTime(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

export function addMinutesToTime(time: string, deltaMinutes: number): string {
  const base = parseHabitTime(time);
  if (base === null) return time;
  return formatHabitTime(base + deltaMinutes);
}

export function defaultHabitReminderTime(frequency: HabitReminderFrequency): string {
  return frequency === 'weekdays' ? '12:30' : '21:30';
}

export function habitReminderFrequencyText(frequency: HabitReminderFrequency): string {
  return frequency === 'weekdays' ? 'on weekdays' : 'every day';
}

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildHabitReminderPlan(
  habits: HabitReminderSource[],
  now: Date = new Date()
): HabitReminderPlanItem[] {
  const items: HabitReminderPlanItem[] = [];
  const todayKey = localDateKey(now);
  const nowMs = now.getTime();

  for (const habit of habits) {
    if (!habit.reminder) continue;
    const startMinutes = parseHabitTime(habit.reminder.time);
    if (startMinutes === null) continue;

    const hour = Math.floor(startMinutes / 60);
    const minute = startMinutes % 60;
    const doneToday = habit.completedDates.includes(todayKey);
    const bodyLabel = habit.frequency === 'weekdays' ? 'Weekday reminder' : 'Daily reminder';

    for (let offset = 0; offset < HABIT_REMINDER_HORIZON_DAYS; offset++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute, 0, 0);
      const weekday = day.getDay();
      if (habit.frequency === 'weekdays' && (weekday === 0 || weekday === 6)) continue;
      if (offset === 0 && doneToday) continue;
      if (day.getTime() <= nowMs) continue;

      items.push({
        habitId: habit.id,
        habitTitle: habit.title,
        kind: 'remind',
        at: day,
        title: habit.title,
        body: `${bodyLabel} · tap to tick it off when you’re done`,
      });

      if (habit.reminder.followUp) {
        items.push({
          habitId: habit.id,
          habitTitle: habit.title,
          kind: 'nudge',
          at: new Date(day.getTime() + NUDGE_DELAY_MINUTES * 60_000),
          title: `Still up for “${habit.title}”?`,
          body: '30-min follow-up · not ticked off yet',
        });
      }
    }
  }

  items.sort((a, b) => a.at.getTime() - b.at.getTime());
  return items.slice(0, HABIT_REMINDER_MAX_SCHEDULED);
}
