import type { PlannerGoal, PlannerSession, PlannerTask } from '@/store/planner.store';
import { EVENTS_STAMP_KEY } from '@/features/calendar/calendarVault';

const CALENDAR_STORAGE_KEY = 'tg_calendar_events_v3';
const PLAN_EVENT_PREFIX = 'plan-ps-';
const SYNC_EVENT = 'tg-calendar-sync';

interface CalendarEventLike {
  id: string;
  title: string;
  date: string;
  time: string;
  category: 'personal' | 'work' | 'reminder' | 'urgent' | 'github' | 'erp';
  completed?: boolean;
  source?: 'local' | 'github' | 'erp';
  sourceUrl?: string;
  sourceMeta?: Record<string, unknown>;
}

function readEvents(): CalendarEventLike[] {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CalendarEventLike[]) : [];
  } catch {
    return [];
  }
}

function writeEvents(events: CalendarEventLike[]) {
  localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(events));
  // Keeps the volatile copy's stamp honest for readers that compare it against the durable mirror.
  localStorage.setItem(EVENTS_STAMP_KEY, String(Date.now()));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  }
}

function isEventOfTasks(event: CalendarEventLike, taskIds: Set<string>): boolean {
  if (typeof event.id !== 'string' || !event.id.startsWith(PLAN_EVENT_PREFIX)) return false;
  for (const taskId of taskIds) {
    if (event.id.startsWith(`${PLAN_EVENT_PREFIX}${taskId}-`)) return true;
  }
  return false;
}

export function removePlannerEventsForTasks(taskIds: string[]): void {
  if (taskIds.length === 0) return;
  const ids = new Set(taskIds);
  const events = readEvents();
  const next = events.filter((e) => !isEventOfTasks(e, ids));
  if (next.length !== events.length) writeEvents(next);
}

export function syncPlannerGoalToCalendar(
  goal: PlannerGoal,
  tasks: PlannerTask[],
  sessions: PlannerSession[]
): number {
  const ids = new Set(tasks.map((t) => t.id));
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const events = readEvents().filter((e) => !isEventOfTasks(e, ids));

  for (const session of sessions) {
    const task = taskById.get(session.taskId);
    if (!task) continue;
    events.push({
      id: `plan-${session.id}-evt`,
      title: `${goal.title} · ${task.title}`,
      date: session.date,
      time: session.time,
      category: 'personal',
      source: 'local',
      completed: task.done,
    });
  }

  writeEvents(events);
  return sessions.length;
}

export function setPlannerTaskEventsCompleted(taskId: string, done: boolean): void {
  const events = readEvents();
  let changed = false;
  const next = events.map((e) => {
    if (typeof e.id === 'string' && e.id.startsWith(`${PLAN_EVENT_PREFIX}${taskId}-`)) {
      if (Boolean(e.completed) !== done) {
        changed = true;
        return { ...e, completed: done };
      }
    }
    return e;
  });
  if (changed) writeEvents(next);
}
