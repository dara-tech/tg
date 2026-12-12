import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface PlannerMember {
  name: string;
  userId?: number;
  accessHash?: string;
  photoId?: string;
  hasPhoto?: boolean;
}

export type PlannerCardTone = 'default' | 'blue' | 'rose' | 'mint' | 'amber' | 'graphite';

export interface PlannerGoal {
  id: string;
  title: string;
  why?: string;
  deadline: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD
  people?: string[];
  members?: PlannerMember[];
  context?: string;
  cardTone?: PlannerCardTone;
  createdAt: number;
}

export interface PlannerTask {
  id: string;
  goalId: string;
  title: string;
  estMinutes: number;
  done: boolean;
  completedAt?: number;
  order: number;
  parentId?: string;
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

function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

interface PlannerState {
  goals: PlannerGoal[];
  tasks: PlannerTask[];
  sessions: PlannerSession[];
  settings: PlannerSettings;

  addGoal: (goal: {
    title: string;
    why?: string;
    deadline: string;
    people?: string[];
    members?: PlannerMember[];
  }) => PlannerGoal;
  updateGoal: (
    id: string,
    patch: Partial<
      Pick<
        PlannerGoal,
        'title' | 'why' | 'deadline' | 'people' | 'members' | 'context' | 'startDate' | 'cardTone'
      >
    >
  ) => void;
  removeGoal: (id: string) => void;

  addTask: (goalId: string, title: string, estMinutes: number, parentId?: string) => PlannerTask;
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

      addGoal: ({ title, why, deadline, people, members }) => {
        const cleanMembers = members
          ?.map((m) => ({ ...m, name: m.name.trim() }))
          .filter((m) => m.name.length > 0);
        const goal: PlannerGoal = {
          id: uid('goal'),
          title: title.trim(),
          why: why?.trim() || undefined,
          deadline,
          startDate: dateKey(),
          people:
            people?.map((p) => p.trim()).filter(Boolean) ||
            (cleanMembers && cleanMembers.length > 0
              ? cleanMembers.map((m) => m.name)
              : undefined),
          members: cleanMembers && cleanMembers.length > 0 ? cleanMembers : undefined,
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

      addTask: (goalId, title, estMinutes, parentId) => {
        const task: PlannerTask = {
          id: uid('task'),
          goalId,
          title: title.trim(),
          estMinutes,
          done: false,
          order: Date.now(),
          parentId,
        };
        set((s) => ({ tasks: [...s.tasks, task] }));
        return task;
      },

      toggleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id
              ? { ...t, done: !t.done, completedAt: t.done ? undefined : Date.now() }
              : t
          ),
        })),

      removeTask: (id) =>
        set((s) => ({
          tasks: s.tasks.filter((t) => t.id !== id && t.parentId !== id),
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
