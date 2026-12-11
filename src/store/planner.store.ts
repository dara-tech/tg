import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface PlannerGoal {
  id: string;
  title: string;
  why?: string;
  deadline: string; // YYYY-MM-DD
  people?: string[];
  context?: string;
  createdAt: number;
}

export interface PlannerTask {
  id: string;
  goalId: string;
  title: string;
  estMinutes: number;
  done: boolean;
  order: number;
}

export interface PlannerSession {
  id: string;
  goalId: string;
  taskId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  minutes: number;
}

export interface PlannerSettings {
  workStartHour: number;
  workEndHour: number;
  dailyCapMinutes: number;
}

export const DEFAULT_PLANNER_SETTINGS: PlannerSettings = {
  workStartHour: 9,
  workEndHour: 21,
  dailyCapMinutes: 180,
};

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface PlannerState {
  goals: PlannerGoal[];
  tasks: PlannerTask[];
  sessions: PlannerSession[];
  settings: PlannerSettings;

  addGoal: (goal: { title: string; why?: string; deadline: string; people?: string[] }) => PlannerGoal;
  updateGoal: (
    id: string,
    patch: Partial<Pick<PlannerGoal, 'title' | 'why' | 'deadline' | 'people' | 'context'>>
  ) => void;
  removeGoal: (id: string) => void;

  addTask: (goalId: string, title: string, estMinutes: number) => PlannerTask;
  toggleTask: (id: string) => void;
  removeTask: (id: string) => void;
  replaceTasksForGoal: (goalId: string, items: Array<{ title: string; estMinutes: number }>) => void;

  setGoalSessions: (goalId: string, sessions: PlannerSession[]) => void;
  clearGoalSessions: (goalId: string) => void;
  updateSettings: (patch: Partial<PlannerSettings>) => void;
}

export const usePlannerStore = create<PlannerState>()(
  persist(
    (set) => ({
      goals: [],
      tasks: [],
      sessions: [],
      settings: { ...DEFAULT_PLANNER_SETTINGS },

      addGoal: ({ title, why, deadline, people }) => {
        const goal: PlannerGoal = {
          id: uid('goal'),
          title: title.trim(),
          why: why?.trim() || undefined,
          deadline,
          people: people?.map((p) => p.trim()).filter(Boolean) || undefined,
          createdAt: Date.now(),
        };
        set((s) => ({ goals: [goal, ...s.goals] }));
        return goal;
      },

      updateGoal: (id, patch) =>
        set((s) => ({
          goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
        })),

      removeGoal: (id) =>
        set((s) => ({
          goals: s.goals.filter((g) => g.id !== id),
          tasks: s.tasks.filter((t) => t.goalId !== id),
          sessions: s.sessions.filter((x) => x.goalId !== id),
        })),

      addTask: (goalId, title, estMinutes) => {
        const task: PlannerTask = {
          id: uid('task'),
          goalId,
          title: title.trim(),
          estMinutes,
          done: false,
          order: Date.now(),
        };
        set((s) => ({ tasks: [...s.tasks, task] }));
        return task;
      },

      toggleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
        })),

      removeTask: (id) =>
        set((s) => ({
          tasks: s.tasks.filter((t) => t.id !== id),
          sessions: s.sessions.filter((x) => x.taskId !== id),
        })),

      replaceTasksForGoal: (goalId, items) =>
        set((s) => ({
          tasks: [
            ...s.tasks.filter((t) => t.goalId !== goalId),
            ...items.map((it, idx) => ({
              id: uid('task'),
              goalId,
              title: it.title,
              estMinutes: it.estMinutes,
              done: false,
              order: idx,
            })),
          ],
          sessions: s.sessions.filter((x) => x.goalId !== goalId),
        })),

      setGoalSessions: (goalId, sessions) =>
        set((s) => ({
          sessions: [...s.sessions.filter((x) => x.goalId !== goalId), ...sessions],
        })),

      clearGoalSessions: (goalId) =>
        set((s) => ({ sessions: s.sessions.filter((x) => x.goalId !== goalId) })),

      updateSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch } })),
    }),
    { name: 'tg-planner-v1' }
  )
);
