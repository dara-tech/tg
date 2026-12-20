export interface Exercise {
  id: string;
  name: string;
  muscle: string;
  equipment: string;
  place?: 'home';
}

export interface RoutineItem {
  exId: string;
  name: string;
  muscle: string;
  sets: number;
  reps: number;
}

export interface Routine {
  id: string;
  name: string;
  items: RoutineItem[];
}

export interface ActiveSet {
  kg: string;
  reps: string;
  done: boolean;
}

export interface ActiveExercise {
  uid: string;
  exId: string;
  name: string;
  muscle: string;
  targetReps: number;
  sets: ActiveSet[];
}

export interface ActiveWorkout {
  name: string;
  startedAt: number;
  exercises: ActiveExercise[];
}

export interface HistorySet {
  kg: number;
  reps: number;
}

export interface HistoryExercise {
  exId: string;
  name: string;
  muscle: string;
  sets: HistorySet[];
}

export interface HistoryEntry {
  id: string;
  name: string;
  ts: number;
  durationMin: number;
  exercises: HistoryExercise[];
}

export const MUSCLES = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];

export const EXERCISES: Exercise[] = [
  { id: 'bench', name: 'Bench Press', muscle: 'Chest', equipment: 'Barbell' },
  { id: 'incline-db', name: 'Incline Dumbbell Press', muscle: 'Chest', equipment: 'Dumbbell' },
  { id: 'cable-fly', name: 'Cable Fly', muscle: 'Chest', equipment: 'Cable' },
  { id: 'pushup', name: 'Push-up', muscle: 'Chest', equipment: 'Bodyweight' },
  { id: 'pullup', name: 'Pull-up', muscle: 'Back', equipment: 'Bodyweight' },
  { id: 'row', name: 'Barbell Row', muscle: 'Back', equipment: 'Barbell' },
  { id: 'lat', name: 'Lat Pulldown', muscle: 'Back', equipment: 'Cable' },
  { id: 'squat', name: 'Back Squat', muscle: 'Legs', equipment: 'Barbell' },
  { id: 'rdl', name: 'Romanian Deadlift', muscle: 'Legs', equipment: 'Barbell' },
  { id: 'legpress', name: 'Leg Press', muscle: 'Legs', equipment: 'Machine' },
  { id: 'calf', name: 'Standing Calf Raise', muscle: 'Legs', equipment: 'Machine' },
  { id: 'ohp', name: 'Overhead Press', muscle: 'Shoulders', equipment: 'Barbell' },
  { id: 'lateral', name: 'Lateral Raise', muscle: 'Shoulders', equipment: 'Dumbbell' },
  { id: 'facepull', name: 'Face Pull', muscle: 'Shoulders', equipment: 'Cable' },
  { id: 'curl', name: 'Dumbbell Curl', muscle: 'Arms', equipment: 'Dumbbell' },
  { id: 'hammer', name: 'Hammer Curl', muscle: 'Arms', equipment: 'Dumbbell' },
  { id: 'tri', name: 'Triceps Pushdown', muscle: 'Arms', equipment: 'Cable' },
  { id: 'plank', name: 'Plank', muscle: 'Core', equipment: 'Bodyweight' },
  { id: 'crunch', name: 'Cable Crunch', muscle: 'Core', equipment: 'Cable' },
  { id: 'twist', name: 'Russian Twist', muscle: 'Core', equipment: 'Bodyweight' },
  { id: 'diamond', name: 'Diamond Push-up', muscle: 'Chest', equipment: 'Bodyweight', place: 'home' },
  { id: 'superman', name: 'Superman', muscle: 'Back', equipment: 'Bodyweight', place: 'home' },
  { id: 'dbrow', name: 'One-arm Dumbbell Row', muscle: 'Back', equipment: 'Dumbbell', place: 'home' },
  { id: 'goblet', name: 'Goblet Squat', muscle: 'Legs', equipment: 'Dumbbell', place: 'home' },
  { id: 'bridge', name: 'Glute Bridge', muscle: 'Legs', equipment: 'Bodyweight', place: 'home' },
  { id: 'lunge', name: 'Walking Lunge', muscle: 'Legs', equipment: 'Dumbbell', place: 'home' },
  { id: 'pike', name: 'Pike Push-up', muscle: 'Shoulders', equipment: 'Bodyweight', place: 'home' },
  { id: 'dip', name: 'Chair Dip', muscle: 'Arms', equipment: 'Bodyweight', place: 'home' },
  { id: 'bicycle', name: 'Bicycle Crunch', muscle: 'Core', equipment: 'Bodyweight', place: 'home' },
  { id: 'legraise', name: 'Lying Leg Raise', muscle: 'Core', equipment: 'Bodyweight', place: 'home' },
];

const EXERCISE_IDS = new Set(EXERCISES.map((e) => e.id));

export function isKnownExercise(id: string): boolean {
  return EXERCISE_IDS.has(id);
}

export function exerciseImageUrl(id: string): string {
  return `/fitness/exercises/${encodeURIComponent(id)}.jpg`;
}

export function createSeedRoutines(): Routine[] {
  return [
    {
      id: 'r-push',
      name: 'Push Day',
      items: [
        { exId: 'bench', name: 'Bench Press', muscle: 'Chest', sets: 4, reps: 8 },
        { exId: 'incline-db', name: 'Incline Dumbbell Press', muscle: 'Chest', sets: 3, reps: 10 },
        { exId: 'ohp', name: 'Overhead Press', muscle: 'Shoulders', sets: 3, reps: 8 },
        { exId: 'lateral', name: 'Lateral Raise', muscle: 'Shoulders', sets: 3, reps: 12 },
      ],
    },
    {
      id: 'r-pull',
      name: 'Pull Day',
      items: [
        { exId: 'pullup', name: 'Pull-up', muscle: 'Back', sets: 4, reps: 8 },
        { exId: 'row', name: 'Barbell Row', muscle: 'Back', sets: 4, reps: 8 },
        { exId: 'lat', name: 'Lat Pulldown', muscle: 'Back', sets: 3, reps: 10 },
        { exId: 'curl', name: 'Dumbbell Curl', muscle: 'Arms', sets: 3, reps: 12 },
      ],
    },
    {
      id: 'r-legs',
      name: 'Leg Day',
      items: [
        { exId: 'squat', name: 'Back Squat', muscle: 'Legs', sets: 4, reps: 8 },
        { exId: 'rdl', name: 'Romanian Deadlift', muscle: 'Legs', sets: 3, reps: 10 },
        { exId: 'legpress', name: 'Leg Press', muscle: 'Legs', sets: 3, reps: 12 },
      ],
    },
    {
      id: 'r-home',
      name: 'Home Workout',
      items: [
        { exId: 'diamond', name: 'Diamond Push-up', muscle: 'Chest', sets: 3, reps: 12 },
        { exId: 'superman', name: 'Superman', muscle: 'Back', sets: 3, reps: 12 },
        { exId: 'goblet', name: 'Goblet Squat', muscle: 'Legs', sets: 3, reps: 12 },
        { exId: 'pike', name: 'Pike Push-up', muscle: 'Shoulders', sets: 3, reps: 8 },
        { exId: 'dip', name: 'Chair Dip', muscle: 'Arms', sets: 3, reps: 10 },
        { exId: 'bicycle', name: 'Bicycle Crunch', muscle: 'Core', sets: 3, reps: 20 },
      ],
    },
  ];
}

export function fmtKg(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return Math.round(n).toLocaleString('en-US');
}

export function fmtMin(mins: number): string {
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return `${mins}m`;
}

export function fmtElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function dayKey(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function fmtDay(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const diff = Math.round((dayKey(now) - dayKey(d)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff > 1 && diff < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function fmtWhen(ts: number): string {
  return `${fmtDay(ts)} · ${fmtClock(ts)}`;
}

export function bestSet<T extends { kg: number | string }>(sets: T[]): T | null {
  let best: T | null = null;
  sets.forEach((st) => {
    if (!best || (Number(st.kg) || 0) > (Number(best!.kg) || 0)) best = st;
  });
  return best;
}

export function activeWorkoutTotals(w: ActiveWorkout): { sets: number; volume: number } {
  let sets = 0;
  let volume = 0;
  w.exercises.forEach((ex) => {
    ex.sets.forEach((st) => {
      if (st.done && Number(st.reps) > 0) {
        sets += 1;
        volume += (Number(st.kg) || 0) * (Number(st.reps) || 0);
      }
    });
  });
  return { sets, volume };
}

export function workoutTotalSets(w: ActiveWorkout): number {
  return w.exercises.reduce((n, ex) => n + ex.sets.length, 0);
}

export function historyTotals(w: HistoryEntry): { sets: number; volume: number } {
  let sets = 0;
  let volume = 0;
  w.exercises.forEach((ex) => {
    ex.sets.forEach((st) => {
      sets += 1;
      volume += (Number(st.kg) || 0) * (Number(st.reps) || 0);
    });
  });
  return { sets, volume };
}

export function muscleSummary(routine: Routine): string {
  const seen: string[] = [];
  routine.items.forEach((it) => {
    if (!seen.includes(it.muscle)) seen.push(it.muscle);
  });
  const head = seen.slice(0, 2).join(' · ');
  return seen.length > 2 ? `${head} +${seen.length - 2}` : head;
}

export function previewExercises(exs: Array<{ name: string }>): string {
  const names = exs.map((e) => e.name);
  if (names.length <= 2) return names.join(' · ') || 'No exercises';
  return `${names.slice(0, 2).join(' · ')} +${names.length - 2}`;
}
