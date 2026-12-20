import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createSeedRoutines,
  type ActiveExercise,
  type ActiveWorkout,
  type HistoryEntry,
  type Routine,
  type RoutineItem,
} from '@/features/fitness/fitnessData';

function newUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function emptySets(count: number) {
  return Array.from({ length: count }, () => ({ kg: '', reps: '', done: false }));
}

interface FitnessState {
  routines: Routine[];
  history: HistoryEntry[];
  workout: ActiveWorkout | null;
  startEmpty: () => void;
  startRoutine: (routineId: string) => void;
  startFromHistory: (entryId: string) => void;
  discardWorkout: () => void;
  saveWorkout: () => void;
  setWorkoutName: (name: string) => void;
  addExercise: (ex: { id: string; name: string; muscle: string }) => void;
  removeExercise: (uid: string) => void;
  addSet: (uid: string) => void;
  updateSet: (uid: string, index: number, field: 'kg' | 'reps', value: string) => void;
  toggleSet: (uid: string, index: number) => void;
  deleteHistory: (id: string) => void;
  saveRoutine: (draft: { id: string | null; name: string; items: RoutineItem[] }) => void;
}

export const useFitnessStore = create<FitnessState>()(
  persist(
    (set) => ({
      routines: createSeedRoutines(),
      history: [],
      workout: null,

      startEmpty: () =>
        set({
          workout: { name: 'Workout', startedAt: Date.now(), exercises: [] },
        }),

      startRoutine: (routineId) =>
        set((s) => {
          const r = s.routines.find((x) => x.id === routineId);
          if (!r) return {};
          const exercises: ActiveExercise[] = r.items.map((it) => {
            const n = Math.max(1, Number(it.sets) || 3);
            return {
              uid: newUid('e'),
              exId: it.exId,
              name: it.name,
              muscle: it.muscle,
              targetReps: Number(it.reps) || 0,
              sets: emptySets(n),
            };
          });
          return { workout: { name: r.name, startedAt: Date.now(), exercises } };
        }),

      startFromHistory: (entryId) =>
        set((s) => {
          const w = s.history.find((x) => x.id === entryId);
          if (!w) return {};
          const exercises: ActiveExercise[] = w.exercises.map((ex) => ({
            uid: newUid('e'),
            exId: ex.exId,
            name: ex.name,
            muscle: ex.muscle,
            targetReps: 0,
            sets: ex.sets.map((st) => ({
              kg: st.kg ? String(st.kg) : '',
              reps: String(st.reps),
              done: false,
            })),
          }));
          return { workout: { name: w.name, startedAt: Date.now(), exercises } };
        }),

      discardWorkout: () => set({ workout: null }),

      saveWorkout: () =>
        set((s) => {
          const w = s.workout;
          if (!w) return {};
          const exercises = w.exercises
            .map((ex) => ({
              exId: ex.exId,
              name: ex.name,
              muscle: ex.muscle,
              sets: ex.sets
                .filter((st) => st.done && Number(st.reps) > 0)
                .map((st) => ({ kg: Number(st.kg) || 0, reps: Number(st.reps) })),
            }))
            .filter((ex) => ex.sets.length > 0);
          if (!exercises.length) return {};
          const now = Date.now();
          const entry: HistoryEntry = {
            id: newUid('h'),
            name: String(w.name || '').trim() || 'Workout',
            ts: now,
            durationMin: Math.max(1, Math.round((now - w.startedAt) / 60000)),
            exercises,
          };
          return { history: [entry, ...s.history], workout: null };
        }),

      setWorkoutName: (name) =>
        set((s) => (s.workout ? { workout: { ...s.workout, name } } : {})),

      addExercise: (ex) =>
        set((s) => {
          if (!s.workout) return {};
          const added: ActiveExercise = {
            uid: newUid('e'),
            exId: ex.id,
            name: ex.name,
            muscle: ex.muscle,
            targetReps: 0,
            sets: emptySets(3),
          };
          return { workout: { ...s.workout, exercises: [...s.workout.exercises, added] } };
        }),

      removeExercise: (uid) =>
        set((s) => {
          if (!s.workout) return {};
          return {
            workout: {
              ...s.workout,
              exercises: s.workout.exercises.filter((ex) => ex.uid !== uid),
            },
          };
        }),

      addSet: (uid) =>
        set((s) => {
          if (!s.workout) return {};
          return {
            workout: {
              ...s.workout,
              exercises: s.workout.exercises.map((ex) => {
                if (ex.uid !== uid) return ex;
                const last = ex.sets[ex.sets.length - 1];
                return { ...ex, sets: [...ex.sets, { kg: last ? last.kg : '', reps: '', done: false }] };
              }),
            },
          };
        }),

      updateSet: (uid, index, field, value) =>
        set((s) => {
          if (!s.workout) return {};
          return {
            workout: {
              ...s.workout,
              exercises: s.workout.exercises.map((ex) => {
                if (ex.uid !== uid) return ex;
                return {
                  ...ex,
                  sets: ex.sets.map((st, i) => (i === index ? { ...st, [field]: value } : st)),
                };
              }),
            },
          };
        }),

      toggleSet: (uid, index) =>
        set((s) => {
          if (!s.workout) return {};
          return {
            workout: {
              ...s.workout,
              exercises: s.workout.exercises.map((ex) => {
                if (ex.uid !== uid) return ex;
                return {
                  ...ex,
                  sets: ex.sets.map((st, i) => (i === index ? { ...st, done: !st.done } : st)),
                };
              }),
            },
          };
        }),

      deleteHistory: (id) =>
        set((s) => ({ history: s.history.filter((w) => w.id !== id) })),

      saveRoutine: (draft) =>
        set((s) => {
          if (draft.id) {
            return {
              routines: s.routines.map((r) =>
                r.id === draft.id ? { id: draft.id as string, name: draft.name, items: draft.items } : r
              ),
            };
          }
          return {
            routines: [
              ...s.routines,
              { id: newUid('r'), name: draft.name, items: draft.items },
            ],
          };
        }),
    }),
    {
      name: 'tg-fitness-v1',
      version: 1,
      partialize: (s) => ({ routines: s.routines, history: s.history, workout: s.workout }),
    }
  )
);
