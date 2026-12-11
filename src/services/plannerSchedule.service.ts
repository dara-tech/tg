import type { PlannerSession, PlannerSettings, PlannerTask } from '@/store/planner.store';

const DAY_MS = 86_400_000;
const MAX_CHUNK_MIN = 90;
const MIN_CHUNK_MIN = 15;
const BREAK_MIN = 10;

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface ScheduleResult {
  sessions: PlannerSession[];
  overflowMinutes: number;
}

/**
 * Schedules pending tasks in order into daily windows
 * (workStartHour–workEndHour, capped by dailyCapMinutes) starting from now.
 * Tasks longer than 90 minutes are split into chunks.
 * When the deadline is far away, tasks are spread evenly across the days
 * from today to the deadline instead of being packed into the first days.
 * Minutes that land after the goal deadline are reported as overflow.
 */
export function buildSchedule(
  tasks: PlannerTask[],
  deadline: string,
  settings: PlannerSettings,
  now: Date = new Date()
): ScheduleResult {
  const pending = tasks
    .filter((t) => !t.done && t.estMinutes > 0)
    .slice()
    .sort((a, b) => a.order - b.order);
  if (pending.length === 0) return { sessions: [], overflowMinutes: 0 };

  const cap = Math.max(30, settings.dailyCapMinutes);
  const windowStart = Math.min(23, Math.max(0, settings.workStartHour)) * 60;
  const windowEnd = Math.min(24, Math.max(1, settings.workEndHour)) * 60;
  const effectiveWindowEnd = Math.max(windowStart + MIN_CHUNK_MIN, windowEnd);

  const baseDay = new Date(now);
  baseDay.setHours(0, 0, 0, 0);
  const deadlineDay = new Date(`${deadline}T23:59:59`);
  const hasDeadline = !Number.isNaN(deadlineDay.getTime());

  const deadlineStart = new Date(`${deadline}T00:00:00`);
  const horizonDays = hasDeadline
    ? Math.max(1, Math.round((deadlineStart.getTime() - baseDay.getTime()) / DAY_MS) + 1)
    : 0;

  const startCursorForDay = (dayIndex: number) => {
    let start = windowStart;
    if (dayIndex === 0) {
      const nowMin = now.getHours() * 60 + now.getMinutes();
      start = Math.max(start, Math.ceil((nowMin + 5) / 15) * 15);
    }
    return start;
  };

  const dayState = new Map<number, { cursor: number; used: number }>();
  const getDayState = (dayIndex: number) => {
    let state = dayState.get(dayIndex);
    if (!state) {
      state = { cursor: startCursorForDay(dayIndex), used: 0 };
      dayState.set(dayIndex, state);
    }
    return state;
  };

  const sessions: PlannerSession[] = [];
  let overflowMinutes = 0;
  const totalTasks = pending.length;

  pending.forEach((task, taskIdx) => {
    let dayIndex =
      horizonDays > 1 && totalTasks > 1
        ? Math.round((taskIdx * (horizonDays - 1)) / (totalTasks - 1))
        : 0;
    let state = getDayState(dayIndex);

    let remaining = task.estMinutes;
    let chunkIdx = 0;

    while (remaining > 0) {
      let guard = 0;
      while (
        guard++ < 400 &&
        (effectiveWindowEnd - state.cursor < MIN_CHUNK_MIN || cap - state.used < MIN_CHUNK_MIN)
      ) {
        dayIndex += 1;
        state = getDayState(dayIndex);
      }

      const available = Math.min(
        remaining,
        MAX_CHUNK_MIN,
        cap - state.used,
        effectiveWindowEnd - state.cursor
      );
      if (available < MIN_CHUNK_MIN) {
        dayIndex += 1;
        state = getDayState(dayIndex);
        continue;
      }

      const day = new Date(baseDay.getTime() + dayIndex * DAY_MS);
      if (hasDeadline && day.getTime() > deadlineDay.getTime()) {
        overflowMinutes += available;
      }

      sessions.push({
        id: `ps-${task.id}-${chunkIdx}`,
        goalId: task.goalId,
        taskId: task.id,
        date: dayKey(day),
        time: `${pad(Math.floor(state.cursor / 60))}:${pad(state.cursor % 60)}`,
        minutes: available,
      });

      remaining -= available;
      state.used += available;
      state.cursor += available + BREAK_MIN;
      chunkIdx += 1;
    }
  });

  return { sessions, overflowMinutes };
}

export function sessionEndTime(session: PlannerSession): string {
  const [h, m] = session.time.split(':').map(Number);
  const end = h * 60 + m + session.minutes;
  return `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`;
}
