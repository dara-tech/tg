'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  History as HistoryIcon,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { useFitnessStore } from '@/store/fitness.store';
import {
  EXERCISES,
  MUSCLES,
  activeWorkoutTotals,
  bestSet,
  exerciseImageUrl,
  fmtDay,
  fmtElapsed,
  fmtKg,
  fmtMin,
  fmtWhen,
  historyTotals,
  isKnownExercise,
  muscleSummary,
  previewExercises,
  workoutTotalSets,
  type ActiveExercise,
  type Exercise,
  type HistoryEntry,
} from './fitnessData';

const FITNESS_ICON = '/icons/fitness.jpg';

type Tab = 'train' | 'history';
type Sheet = null | 'routine' | 'finish' | 'detail' | 'discard';
type PickerCtx = null | 'workout' | 'routine';

interface RoutineDraftItem {
  key: string;
  exId: string;
  name: string;
  muscle: string;
  sets: string;
  reps: string;
}

interface RoutineDraft {
  id: string | null;
  name: string;
  items: RoutineDraftItem[];
}

const THUMB_CLASS: Record<number, string> = {
  40: 'h-10 w-10 rounded-xl',
  36: 'h-9 w-9 rounded-[11px]',
  32: 'h-8 w-8 rounded-[10px]',
  28: 'h-7 w-7 rounded-[9px]',
};
const THUMB_ICON: Record<number, number> = { 40: 17, 36: 16, 32: 14, 28: 13 };

function draftKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function ExThumb({ exId, size }: { exId: string; size: 28 | 32 | 36 | 40 }) {
  if (isKnownExercise(exId)) {
    return (
      <img
        src={exerciseImageUrl(exId)}
        alt=""
        loading="lazy"
        decoding="async"
        className={`block shrink-0 bg-tg-bg-secondary object-cover ${THUMB_CLASS[size]}`}
      />
    );
  }
  return (
    <span
      className={`grid shrink-0 place-items-center bg-tg-text/5 text-tg-text-secondary ${THUMB_CLASS[size]}`}
    >
      <Dumbbell size={THUMB_ICON[size]} />
    </span>
  );
}

function StatTile({ dot, value, label }: { dot: string; value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-tg-border/35 bg-tg-surface px-3 py-2.5">
      <b className="flex items-center gap-1.5 text-[17px] font-semibold leading-none tabular-nums">
        <i className={`block h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
        <span>{value}</span>
      </b>
      <span className="mt-1.5 block text-[10px] text-tg-text-secondary">{label}</span>
    </div>
  );
}

function HistoryCard({ entry, onOpen }: { entry: HistoryEntry; onOpen: (id: string) => void }) {
  const t = historyTotals(entry);
  return (
    <button
      type="button"
      onClick={() => onOpen(entry.id)}
      className="flex w-full shrink-0 flex-col gap-1.5 rounded-[20px] border border-tg-border/40 bg-tg-surface px-3.5 py-3 text-left transition-transform active:scale-[.99]"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <img src={FITNESS_ICON} alt="" className="h-[34px] w-[34px] shrink-0 rounded-[11px] object-cover" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[13.5px] font-semibold">{entry.name}</b>
          <span className="mt-0.5 block text-[10.5px] tabular-nums text-tg-text-secondary">
            {fmtWhen(entry.ts)} · {fmtMin(entry.durationMin)}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-tg-text-hint" />
      </div>
      <div className="text-[11.5px] font-semibold tabular-nums">
        {t.sets} {t.sets === 1 ? 'set' : 'sets'} · {fmtKg(t.volume)} kg
      </div>
      <span className="block truncate text-[10.5px] leading-relaxed text-tg-text-hint">
        {previewExercises(entry.exercises)}
      </span>
    </button>
  );
}

export default function FitnessScreen() {
  const navigate = useNavigate();

  const routines = useFitnessStore((s) => s.routines);
  const history = useFitnessStore((s) => s.history);
  const workout = useFitnessStore((s) => s.workout);
  const startEmpty = useFitnessStore((s) => s.startEmpty);
  const startRoutine = useFitnessStore((s) => s.startRoutine);
  const startFromHistory = useFitnessStore((s) => s.startFromHistory);
  const discardWorkout = useFitnessStore((s) => s.discardWorkout);
  const saveWorkout = useFitnessStore((s) => s.saveWorkout);
  const setWorkoutName = useFitnessStore((s) => s.setWorkoutName);
  const addExercise = useFitnessStore((s) => s.addExercise);
  const removeExercise = useFitnessStore((s) => s.removeExercise);
  const addSet = useFitnessStore((s) => s.addSet);
  const updateSet = useFitnessStore((s) => s.updateSet);
  const toggleSet = useFitnessStore((s) => s.toggleSet);
  const deleteHistory = useFitnessStore((s) => s.deleteHistory);
  const saveRoutine = useFitnessStore((s) => s.saveRoutine);

  const [tab, setTab] = useState<Tab>('train');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [routineDraft, setRoutineDraft] = useState<RoutineDraft | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pickerCtx, setPickerCtx] = useState<PickerCtx>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerMuscle, setPickerMuscle] = useState('All');
  const [pickerPlace, setPickerPlace] = useState('All');
  const [now, setNow] = useState(() => Date.now());

  const wkBodyRef = useRef<HTMLDivElement>(null);
  const sheetBodyRef = useRef<HTMLDivElement>(null);

  const startedAt = workout?.startedAt ?? null;
  useEffect(() => {
    if (startedAt == null) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [startedAt]);

  const pickerResults = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      const okMuscle = pickerMuscle === 'All' || ex.muscle === pickerMuscle;
      const place = ex.place || 'gym';
      const okPlace = pickerPlace === 'All' || place === pickerPlace.toLowerCase();
      const okQ =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        ex.muscle.toLowerCase().includes(q) ||
        place.includes(q);
      return okMuscle && okPlace && okQ;
    });
  }, [pickerQuery, pickerMuscle, pickerPlace]);

  const pickerTrimmed = pickerQuery.trim();
  const showCreateCustom =
    Boolean(pickerTrimmed.toLowerCase()) &&
    !pickerResults.some((ex) => ex.name.toLowerCase() === pickerTrimmed.toLowerCase());

  const resetPicker = () => {
    setPickerCtx(null);
    setPickerQuery('');
    setPickerMuscle('All');
    setPickerPlace('All');
  };

  const openPicker = (ctx: Exclude<PickerCtx, null>) => {
    setPickerCtx(ctx);
    setPickerQuery('');
    setPickerMuscle('All');
    setPickerPlace('All');
  };

  const closeSheet = () => {
    setSheet(null);
    setDetailId(null);
    setConfirmDeleteId(null);
    setRoutineDraft(null);
    resetPicker();
  };

  const handleTab = (next: Tab) => {
    setTab(next);
    setConfirmDeleteId(null);
  };

  const handleStartEmpty = () => {
    startEmpty();
    setSheet(null);
    resetPicker();
    setTab('train');
  };

  const handleStartRoutine = (routineId: string) => {
    startRoutine(routineId);
    setSheet(null);
    resetPicker();
    setTab('train');
  };

  const openRoutineNew = () => {
    setRoutineDraft({ id: null, name: '', items: [] });
    setSheet('routine');
    resetPicker();
  };

  const openRoutineEdit = (routineId: string) => {
    const r = routines.find((x) => x.id === routineId);
    if (!r) return;
    setRoutineDraft({
      id: r.id,
      name: r.name,
      items: r.items.map((it, i) => ({
        key: `k${i}`,
        exId: it.exId,
        name: it.name,
        muscle: it.muscle,
        sets: String(it.sets),
        reps: String(it.reps),
      })),
    });
    setSheet('routine');
    resetPicker();
  };

  const updateDraftItem = (idx: number, field: 'sets' | 'reps', value: string) => {
    setRoutineDraft((prev) =>
      prev ? { ...prev, items: prev.items.map((it, i) => (i === idx ? { ...it, [field]: value } : it)) } : prev
    );
  };

  const removeDraftItem = (idx: number) => {
    setRoutineDraft((prev) => (prev ? { ...prev, items: prev.items.filter((_, i) => i !== idx) } : prev));
  };

  const handlePickExercise = (ex: { id: string; name: string; muscle: string }) => {
    if (pickerCtx === 'routine') {
      setRoutineDraft((prev) =>
        prev
          ? {
              ...prev,
              items: [
                ...prev.items,
                { key: draftKey(), exId: ex.id, name: ex.name, muscle: ex.muscle, sets: '3', reps: '10' },
              ],
            }
          : prev
      );
      resetPicker();
      requestAnimationFrame(() => {
        const el = sheetBodyRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    } else if (pickerCtx === 'workout' && workout) {
      addExercise(ex);
      resetPicker();
      requestAnimationFrame(() => {
        const el = wkBodyRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    }
    toast(`Added ${ex.name}`, 'success');
  };

  const handlePickCustom = () => {
    const name = pickerTrimmed;
    if (!name) return;
    const muscle = pickerMuscle === 'All' ? 'Other' : pickerMuscle;
    handlePickExercise({ id: `custom-${Date.now().toString(36)}`, name, muscle });
  };

  const handleSaveRoutine = () => {
    const d = routineDraft;
    if (!d) return;
    if (!d.name.trim()) {
      toast('Name your routine', 'info');
      return;
    }
    if (!d.items.length) {
      toast('Add at least one exercise', 'info');
      return;
    }
    const items = d.items.map((it) => ({
      exId: it.exId,
      name: it.name,
      muscle: it.muscle,
      sets: Math.max(1, Math.min(10, parseInt(it.sets, 10) || 3)),
      reps: Math.max(1, Math.min(50, parseInt(it.reps, 10) || 10)),
    }));
    saveRoutine({ id: d.id, name: d.name.trim(), items });
    setSheet(null);
    setRoutineDraft(null);
    resetPicker();
    toast('Routine saved', 'success');
  };

  const handleToggleSet = (ex: ActiveExercise, index: number) => {
    const st = ex.sets[index];
    if (!st) return;
    if (!st.done && !String(st.reps || '').trim()) {
      toast('Enter reps first', 'info');
      requestAnimationFrame(() => {
        const input = document.querySelector<HTMLInputElement>(
          `input[data-reps="${ex.uid}:${index}"]`
        );
        input?.focus();
      });
      return;
    }
    toggleSet(ex.uid, index);
  };

  const handleRemoveExercise = (ex: ActiveExercise) => {
    removeExercise(ex.uid);
    toast(`Removed ${ex.name}`, 'info');
  };

  const hasLoggedWork = Boolean(
    workout &&
      workout.exercises.some((ex) =>
        ex.sets.some((st) => st.done || String(st.kg || '').trim() || String(st.reps || '').trim())
      )
  );

  const handleCancelWorkout = () => {
    if (!workout) return;
    if (hasLoggedWork) setSheet('discard');
    else discardWorkout();
  };

  const handleOpenFinish = () => {
    if (!workout) return;
    if (!workout.exercises.length) {
      toast('Add an exercise first', 'info');
      return;
    }
    const totals = activeWorkoutTotals(workout);
    if (!totals.sets) {
      toast('Tick a completed set first', 'info');
      return;
    }
    setSheet('finish');
  };

  const handleSaveWorkout = () => {
    if (!workout) return;
    const totals = activeWorkoutTotals(workout);
    if (!totals.sets) {
      toast('Tick a completed set first', 'info');
      return;
    }
    saveWorkout();
    setSheet(null);
    setTab('train');
    toast('Workout saved', 'success');
  };

  const handleDiscardWorkout = () => {
    discardWorkout();
    setSheet(null);
    toast('Workout discarded', 'info');
  };

  const handleOpenDetail = (id: string) => {
    if (!history.some((w) => w.id === id)) return;
    setDetailId(id);
    setConfirmDeleteId(null);
    setSheet('detail');
  };

  const handleRepeatWorkout = (id: string) => {
    startFromHistory(id);
    setSheet(null);
    setDetailId(null);
    setConfirmDeleteId(null);
    toast('Workout started', 'success');
  };

  const handleDeleteWorkout = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    deleteHistory(id);
    setConfirmDeleteId(null);
    setDetailId(null);
    setSheet(null);
    toast('Workout deleted', 'success');
  };

  const lastPerformance = (exId: string): string | null => {
    for (const w of history) {
      const ex = w.exercises.find((x) => x.exId === exId);
      if (ex && ex.sets.length) {
        const b = bestSet(ex.sets);
        if (!b) return null;
        return (Number(b.kg) || 0) > 0 ? `${b.kg} kg × ${b.reps}` : `Bodyweight × ${b.reps}`;
      }
    }
    return null;
  };

  const canSaveRoutine = Boolean(routineDraft && routineDraft.name.trim() && routineDraft.items.length > 0);
  const weekAgo = Date.now() - 7 * 86400000;

  let wkCount = 0;
  let wkSets = 0;
  let wkVol = 0;
  history.forEach((w) => {
    if (w.ts >= weekAgo) {
      wkCount += 1;
      const t = historyTotals(w);
      wkSets += t.sets;
      wkVol += t.volume;
    }
  });

  const recentHistory = history.filter((w) => w.ts >= weekAgo);
  const earlierHistory = history.filter((w) => w.ts < weekAgo);

  const emptyListCard = (iconSize: number, title: string, body: string) => (
    <div className="flex shrink-0 flex-col items-center gap-2 rounded-[26px] border border-dashed border-tg-border/50 bg-tg-surface px-6 py-7 text-center">
      <Dumbbell size={iconSize} className="text-tg-text-hint" />
      <b className="text-[13.5px] font-semibold">{title}</b>
      <p className="max-w-[250px] text-[11.5px] leading-relaxed text-tg-text-secondary">{body}</p>
    </div>
  );

  const trainView = (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-24 pt-2.5 md:pb-10">
      <button
        type="button"
        onClick={handleStartEmpty}
        className="flex w-full shrink-0 items-center gap-3 rounded-[22px] border border-tg-border/40 bg-tg-surface p-3.5 text-left transition-transform active:scale-[.99]"
      >
        <img src={FITNESS_ICON} alt="" className="h-11 w-11 shrink-0 rounded-[14px] object-cover" />
        <span className="min-w-0 flex-1">
          <b className="block text-[14.5px] font-semibold">Start empty workout</b>
          <span className="mt-0.5 block text-[11px] text-tg-text-secondary">Add exercises as you go</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-tg-text-hint" />
      </button>

      <div className="grid shrink-0 grid-cols-3 gap-2">
        <StatTile dot="bg-tg-blue" value={String(wkCount)} label="workouts this week" />
        <StatTile dot="bg-tg-green" value={String(wkSets)} label="sets this week" />
        <StatTile dot="bg-amber-500" value={fmtKg(wkVol)} label="kg lifted this week" />
      </div>

      <div className="flex shrink-0 items-center justify-between px-0.5 pt-1">
        <span className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
          Routines
        </span>
        <button type="button" onClick={openRoutineNew} className="text-[11px] font-semibold text-tg-blue">
          New routine
        </button>
      </div>

      {routines.map((r) => (
        <div
          key={r.id}
          className="flex shrink-0 items-center gap-2.5 rounded-[20px] border border-tg-border/40 bg-tg-surface px-3 py-2.5"
        >
          <img src={FITNESS_ICON} alt="" className="h-[38px] w-[38px] shrink-0 rounded-xl object-cover" />
          <button type="button" onClick={() => handleStartRoutine(r.id)} className="min-w-0 flex-1 py-0.5 text-left">
            <b className="block truncate text-[13.5px] font-semibold">{r.name}</b>
            <span className="mt-0.5 block truncate text-[10.5px] text-tg-text-secondary">
              {r.items.length} exercise{r.items.length === 1 ? '' : 's'} · {muscleSummary(r)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => openRoutineEdit(r.id)}
            aria-label={`Edit ${r.name}`}
            className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-tg-text/5 text-tg-text-secondary transition-transform active:scale-95"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            onClick={() => handleStartRoutine(r.id)}
            aria-label={`Start ${r.name}`}
            className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-tg-blue text-white transition-transform active:scale-95"
          >
            <Play size={14} />
          </button>
        </div>
      ))}

      <div className="flex shrink-0 items-center justify-between px-0.5 pt-1">
        <span className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
          Recent
        </span>
        {history.length > 0 && (
          <button type="button" onClick={() => handleTab('history')} className="text-[11px] font-semibold text-tg-blue">
            View all
          </button>
        )}
      </div>

      {history.length ? (
        history.slice(0, 2).map((w) => <HistoryCard key={w.id} entry={w} onOpen={handleOpenDetail} />)
      ) : (
        emptyListCard(
          26,
          'No workouts yet',
          'Start a routine or an empty workout — your finished sessions will show up here.'
        )
      )}
    </div>
  );

  const historyView =
    history.length === 0 ? (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-24 pt-2.5 md:pb-10">
        <div className="flex shrink-0 flex-col items-center gap-2 rounded-[26px] border border-dashed border-tg-border/50 bg-tg-surface px-6 py-8 text-center">
          <Dumbbell size={30} className="text-tg-text-hint" />
          <b className="text-[13.5px] font-semibold">No workouts yet</b>
          <p className="max-w-[250px] text-[11.5px] leading-relaxed text-tg-text-secondary">
            Finish your first workout and it will show up here with every set you logged.
          </p>
          <button
            type="button"
            onClick={handleStartEmpty}
            className="mt-1 rounded-xl bg-tg-blue px-3.5 py-2 text-[11.5px] font-semibold text-white transition-transform active:scale-95"
          >
            Start workout
          </button>
        </div>
      </div>
    ) : (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-24 pt-2.5 md:pb-10">
        {recentHistory.length > 0 && (
          <>
            <div className="flex shrink-0 items-center justify-between px-0.5 pt-1">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                This week
              </span>
              <span className="text-[10px] text-tg-text-hint">
                {recentHistory.length} workout{recentHistory.length === 1 ? '' : 's'}
              </span>
            </div>
            {recentHistory.map((w) => (
              <HistoryCard key={w.id} entry={w} onOpen={handleOpenDetail} />
            ))}
          </>
        )}
        {earlierHistory.length > 0 && (
          <>
            <div className="flex shrink-0 items-center justify-between px-0.5 pt-1">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                Earlier
              </span>
              <span className="text-[10px] text-tg-text-hint">
                {earlierHistory.length} workout{earlierHistory.length === 1 ? '' : 's'}
              </span>
            </div>
            {earlierHistory.map((w) => (
              <HistoryCard key={w.id} entry={w} onOpen={handleOpenDetail} />
            ))}
          </>
        )}
      </div>
    );

  const homeView = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-3 items-center border-b border-tg-border/15 bg-tg-bg/95 px-4 pb-2.5 pt-3 backdrop-blur-xl safe-top">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('/tools')}
            aria-label="Back to Tools"
            className="grid h-9 w-9 place-items-center rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>
        <h1 className="flex items-center justify-center gap-1.5 truncate text-center text-[17px] font-bold">
          <img src={FITNESS_ICON} alt="" className="h-[22px] w-[22px] shrink-0 rounded-[7px] object-cover" />
          Fitness
        </h1>
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={openRoutineNew}
            aria-label="New routine"
            className="grid h-9 w-9 place-items-center rounded-full bg-tg-blue text-white transition-transform active:scale-95"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="shrink-0 px-4 pb-1 pt-2.5">
        <div className="mx-auto grid w-full max-w-lg grid-cols-2 gap-0.5 rounded-2xl border border-tg-border/40 bg-tg-surface p-1">
          <button
            type="button"
            onClick={() => handleTab('train')}
            className={`flex h-[30px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
              tab === 'train'
                ? 'border-tg-border/45 bg-tg-bg text-tg-text'
                : 'border-transparent text-tg-text-secondary'
            }`}
          >
            Train
          </button>
          <button
            type="button"
            onClick={() => handleTab('history')}
            className={`flex h-[30px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
              tab === 'history'
                ? 'border-tg-border/45 bg-tg-bg text-tg-text'
                : 'border-transparent text-tg-text-secondary'
            }`}
          >
            <HistoryIcon className={`h-[13px] w-[13px] ${tab === 'history' ? 'text-tg-blue' : ''}`} />
            History
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
        {tab === 'history' ? historyView : trainView}
      </div>
    </div>
  );

  let workoutView: ReactNode = null;
  if (workout) {
    const totals = activeWorkoutTotals(workout);
    const totalSets = workoutTotalSets(workout);
    const elapsed = fmtElapsed(now - workout.startedAt);

    workoutView = (
      <div className="flex h-full min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-2.5 border-b border-tg-border/15 bg-tg-bg/95 px-4 pb-2.5 pt-3 backdrop-blur-xl safe-top">
          <button
            type="button"
            onClick={handleCancelWorkout}
            aria-label="Close workout"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95"
          >
            <X size={18} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <b className="block truncate text-[15px] font-bold">{workout.name}</b>
            <span className="mt-0.5 block text-[10.5px] text-tg-text-secondary">
              In progress · {fmtDay(workout.startedAt)}
            </span>
          </div>
          <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-tg-blue/10 px-2.5 text-[11px] font-bold tabular-nums text-tg-blue">
            <Clock size={13} />
            <span>{elapsed}</span>
          </span>
        </div>

        <div ref={wkBodyRef} className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
          <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-4 pt-3.5">
            <div className="grid shrink-0 grid-cols-3 gap-2">
              <StatTile dot="bg-tg-blue" value={elapsed} label="duration" />
              <StatTile dot="bg-tg-green" value={`${totals.sets}/${totalSets}`} label="sets done" />
              <StatTile dot="bg-amber-500" value={fmtKg(totals.volume)} label="kg lifted" />
            </div>

            {workout.exercises.length === 0 ? (
              <div className="flex shrink-0 flex-col items-center gap-2 rounded-[22px] border border-dashed border-tg-border/50 bg-tg-surface px-5 py-6 text-center">
                <Dumbbell size={28} className="text-tg-text-hint" />
                <b className="text-[13.5px] font-semibold">No exercises yet</b>
                <p className="max-w-[240px] text-[11.5px] leading-relaxed text-tg-text-secondary">
                  Add your first exercise to start logging sets — weight and reps for each set.
                </p>
              </div>
            ) : (
              workout.exercises.map((ex) => {
                const last = lastPerformance(ex.exId);
                return (
                  <div
                    key={ex.uid}
                    className="flex shrink-0 flex-col gap-2 rounded-2xl border border-tg-border/40 bg-tg-surface px-3 pb-2.5 pt-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ExThumb exId={ex.exId} size={40} />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <b className="text-sm font-semibold">{ex.name}</b>
                        <span className="shrink-0 rounded-full bg-tg-blue/10 px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.02em] text-tg-blue">
                          {ex.muscle}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveExercise(ex)}
                        aria-label={`Remove ${ex.name}`}
                        className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-tg-red/10 text-tg-red transition-transform active:scale-95"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    {last && (
                      <p className="pl-[50px] text-[10.5px] tabular-nums text-tg-text-hint">Last time · {last}</p>
                    )}
                    <div className="grid grid-cols-[30px_1fr_1fr_34px] items-center gap-2 pt-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-tg-text-hint">
                      <span>Set</span>
                      <span className="text-center">Kg</span>
                      <span className="text-center">Reps</span>
                      <span />
                    </div>
                    {ex.sets.map((st, i) => (
                      <div key={i} className="grid grid-cols-[30px_1fr_1fr_34px] items-center gap-2">
                        <span
                          className={`grid h-[26px] w-[26px] place-items-center rounded-full text-[11px] font-bold tabular-nums transition-colors ${
                            st.done ? 'bg-tg-blue/10 text-tg-blue' : 'bg-tg-text/5 text-tg-text-secondary'
                          }`}
                        >
                          {i + 1}
                        </span>
                        <input
                          inputMode="decimal"
                          value={st.kg}
                          onChange={(e) => updateSet(ex.uid, i, 'kg', e.target.value)}
                          placeholder="kg"
                          aria-label={`Weight set ${i + 1}`}
                          className={`h-9 w-full rounded-[11px] border bg-tg-bg px-1 text-center text-sm font-bold tabular-nums outline-none placeholder:font-semibold placeholder:text-tg-text-hint focus:border-tg-blue/75 ${
                            st.done ? 'border-tg-blue/35' : 'border-tg-border/55'
                          }`}
                        />
                        <input
                          inputMode="numeric"
                          value={st.reps}
                          onChange={(e) => updateSet(ex.uid, i, 'reps', e.target.value)}
                          data-reps={`${ex.uid}:${i}`}
                          placeholder={ex.targetReps ? String(ex.targetReps) : 'reps'}
                          aria-label={`Reps set ${i + 1}`}
                          className={`h-9 w-full rounded-[11px] border bg-tg-bg px-1 text-center text-sm font-bold tabular-nums outline-none placeholder:font-semibold placeholder:text-tg-text-hint focus:border-tg-blue/75 ${
                            st.done ? 'border-tg-blue/35' : 'border-tg-border/55'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleSet(ex, i)}
                          aria-label={`Complete set ${i + 1} of ${ex.name}`}
                          className={`grid h-8 w-8 place-items-center rounded-[10px] border transition active:scale-95 ${
                            st.done
                              ? 'border-tg-blue bg-tg-blue text-white'
                              : 'border-tg-border/60 bg-tg-bg text-tg-text-hint'
                          }`}
                        >
                          <Check size={14} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addSet(ex.uid)}
                      className="mt-0.5 inline-flex h-8 items-center justify-center gap-1.5 self-start rounded-[10px] border border-dashed border-tg-border/55 px-3 text-[11px] font-semibold text-tg-text-secondary transition-transform active:scale-95"
                    >
                      <Plus size={13} /> Add set
                    </button>
                  </div>
                );
              })
            )}

            <button
              type="button"
              onClick={() => openPicker('workout')}
              className="flex h-[46px] w-full shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-tg-blue/55 bg-tg-blue/5 text-[13px] font-semibold text-tg-blue transition-transform active:scale-[.99]"
            >
              <Plus size={15} /> Add exercise
            </button>
          </div>
        </div>

        <div className="shrink-0 border-t border-tg-border/20 bg-tg-bg px-4 pb-4 pt-2.5">
          <div className="mx-auto flex w-full max-w-lg flex-col gap-2">
            <div className="flex items-center justify-between px-0.5 text-[11px] font-medium tabular-nums text-tg-text-secondary">
              <span>
                {totals.sets} of {totalSets} sets done
              </span>
              <span>{fmtKg(totals.volume)} kg</span>
            </div>
            <button
              type="button"
              onClick={handleOpenFinish}
              aria-label="Finish workout"
              className="flex h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-tg-blue text-sm font-semibold text-white transition active:scale-[.99] active:opacity-90"
            >
              <Check size={16} /> Finish workout
            </button>
          </div>
        </div>
      </div>
    );
  }

  const finishDoneEx = workout
    ? workout.exercises
        .map((ex) => ({
          exId: ex.exId,
          name: ex.name,
          muscle: ex.muscle,
          sets: ex.sets.filter((st) => st.done && Number(st.reps) > 0),
        }))
        .filter((ex) => ex.sets.length > 0)
    : [];
  const finishDurationMin = workout
    ? Math.max(1, Math.round((now - workout.startedAt) / 60000))
    : 1;

  const detailEntry = sheet === 'detail' ? history.find((x) => x.id === detailId) ?? null : null;

  const pickerCtxLabel =
    pickerCtx === 'routine'
      ? `Tap an exercise to add it to ${(routineDraft && routineDraft.name.trim()) || 'this routine'}`
      : `Tap an exercise to add it to ${workout ? workout.name : 'this workout'}`;

  const chipClass = (on: boolean) =>
    `inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
      on ? 'border-tg-blue bg-tg-blue text-white' : 'border-tg-border/55 bg-tg-bg text-tg-text-secondary'
    }`;

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-tg-bg text-tg-text">
      {workout ? workoutView : homeView}

      {sheet === 'routine' && routineDraft && (
        <>
          <div className="absolute inset-0 z-40 bg-black/60 animate-fade-in" />
          <div className="absolute inset-x-0 bottom-0 top-[72px] z-50 mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border-t border-tg-border/40 bg-tg-bg animate-slide-up">
            <div className="mx-auto mb-0.5 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-tg-text/20" />
            <div className="flex shrink-0 items-center justify-between border-b border-tg-border/30 px-4 pb-3 pt-2">
              <button type="button" onClick={closeSheet} className="min-w-[48px] py-1 text-left text-sm font-semibold text-tg-blue">
                Cancel
              </button>
              <h2 className="text-base font-semibold">{routineDraft.id ? 'Edit routine' : 'New routine'}</h2>
              <button
                type="button"
                onClick={handleSaveRoutine}
                disabled={!canSaveRoutine}
                className="min-w-[48px] py-1 text-right text-sm font-semibold text-tg-blue disabled:opacity-40"
              >
                Save
              </button>
            </div>
            <div ref={sheetBodyRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto scrollbar-hide px-4 pb-6 pt-3.5">
              <div className="rounded-2xl border border-tg-border/40 bg-tg-surface px-3.5 py-3">
                <div className="mb-1.5 text-[11px] font-medium text-tg-text-secondary">Routine name</div>
                <input
                  value={routineDraft.name}
                  onChange={(e) => setRoutineDraft({ ...routineDraft, name: e.target.value })}
                  placeholder="e.g. Push Day"
                  aria-label="Routine name"
                  className="w-full bg-transparent text-[15px] font-semibold text-tg-text outline-none placeholder:text-tg-text-secondary"
                />
              </div>
              <div className="flex shrink-0 items-center justify-between px-0.5 pt-1">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                  Exercises
                </span>
                <span className="text-[10px] text-tg-text-hint">
                  {routineDraft.items.length} added · sets × reps
                </span>
              </div>
              {routineDraft.items.length === 0
                ? emptyListCard(
                    26,
                    'No exercises yet',
                    'Add the exercises you want this routine to load when you start it.'
                  )
                : routineDraft.items.map((it, i) => (
                    <div
                      key={it.key}
                      className="flex shrink-0 items-center gap-2 rounded-2xl border border-tg-border/40 bg-tg-surface px-2.5 py-2"
                    >
                      <span className="relative shrink-0">
                        <ExThumb exId={it.exId} size={36} />
                        <span className="absolute -left-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full border-[1.5px] border-tg-surface bg-tg-blue px-0.5 text-[9px] font-bold tabular-nums text-white">
                          {i + 1}
                        </span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <b className="block truncate text-[12.5px] font-semibold">{it.name}</b>
                        <span className="mt-0.5 block text-[10px] text-tg-text-secondary">{it.muscle}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-tg-text-secondary">
                        <input
                          inputMode="numeric"
                          value={it.sets}
                          onChange={(e) => updateDraftItem(i, 'sets', e.target.value)}
                          aria-label={`Sets for ${it.name}`}
                          className="h-[30px] w-8 rounded-[9px] border border-tg-border/55 bg-tg-bg px-0 text-center text-xs font-bold tabular-nums text-tg-text outline-none focus:border-tg-blue/75"
                        />
                        <span>×</span>
                        <input
                          inputMode="numeric"
                          value={it.reps}
                          onChange={(e) => updateDraftItem(i, 'reps', e.target.value)}
                          aria-label={`Reps for ${it.name}`}
                          className="h-[30px] w-8 rounded-[9px] border border-tg-border/55 bg-tg-bg px-0 text-center text-xs font-bold tabular-nums text-tg-text outline-none focus:border-tg-blue/75"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeDraftItem(i)}
                        aria-label={`Remove ${it.name}`}
                        className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-tg-red/10 text-tg-red transition-transform active:scale-95"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
              <button
                type="button"
                onClick={() => openPicker('routine')}
                className="flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-tg-blue/55 bg-tg-blue/5 text-xs font-semibold text-tg-blue transition-transform active:scale-[.99]"
              >
                <Plus size={15} /> Add exercise
              </button>
              <p className="px-0.5 text-[10.5px] leading-relaxed text-tg-text-hint">
                Exercises load in this order when you start the routine. Sets × reps are just a guide — log whatever
                you actually lift.
              </p>
            </div>
          </div>
        </>
      )}

      {sheet === 'finish' && workout && (
        <>
          <div className="absolute inset-0 z-40 bg-black/60 animate-fade-in" />
          <div className="absolute inset-x-0 bottom-0 top-[72px] z-50 mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border-t border-tg-border/40 bg-tg-bg animate-slide-up">
            <div className="mx-auto mb-0.5 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-tg-text/20" />
            <div className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-1.5">
              <div>
                <h2 className="flex items-center gap-1.5 text-base font-semibold">
                  <Check size={16} className="text-tg-blue" /> Workout complete
                </h2>
                <p className="mt-0.5 text-[11px] leading-snug text-tg-text-secondary">
                  {fmtDay(workout.startedAt)} · Review it and save to your history.
                </p>
              </div>
              <button
                type="button"
                onClick={closeSheet}
                aria-label="Close"
                className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-tg-text/10 text-tg-text-secondary transition-transform active:scale-95"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto scrollbar-hide px-4 pb-6 pt-3.5">
              <div className="rounded-2xl border border-tg-border/40 bg-tg-surface px-3.5 py-3">
                <div className="mb-1.5 text-[11px] font-medium text-tg-text-secondary">Workout name</div>
                <input
                  value={workout.name}
                  onChange={(e) => setWorkoutName(e.target.value)}
                  placeholder="Workout name"
                  aria-label="Workout name"
                  className="w-full bg-transparent text-[15px] font-semibold text-tg-text outline-none placeholder:text-tg-text-secondary"
                />
              </div>
              <div className="grid shrink-0 grid-cols-2 gap-2">
                <div className="rounded-2xl border border-tg-border/35 bg-tg-surface px-3.5 py-3">
                  <span className="block text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                    Duration
                  </span>
                  <b className="mt-1.5 block text-[22px] font-semibold leading-none tracking-tight tabular-nums">
                    {fmtMin(finishDurationMin)}
                  </b>
                </div>
                <div className="rounded-2xl border border-tg-border/35 bg-tg-surface px-3.5 py-3">
                  <span className="block text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                    Sets
                  </span>
                  <b className="mt-1.5 block text-[22px] font-semibold leading-none tracking-tight tabular-nums">
                    {activeWorkoutTotals(workout).sets}
                  </b>
                </div>
                <div className="rounded-2xl border border-tg-border/35 bg-tg-surface px-3.5 py-3">
                  <span className="block text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                    Volume
                  </span>
                  <b className="mt-1.5 block text-[22px] font-semibold leading-none tracking-tight tabular-nums">
                    {fmtKg(activeWorkoutTotals(workout).volume)} kg
                  </b>
                </div>
                <div className="rounded-2xl border border-tg-border/35 bg-tg-surface px-3.5 py-3">
                  <span className="block text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                    Exercises
                  </span>
                  <b className="mt-1.5 block text-[22px] font-semibold leading-none tracking-tight tabular-nums">
                    {finishDoneEx.length}
                  </b>
                </div>
              </div>
              {finishDoneEx.length > 0 && (
                <div className="shrink-0 overflow-hidden rounded-2xl border border-tg-border/40 bg-tg-surface">
                  {finishDoneEx.map((ex, idx) => {
                    let vol = 0;
                    ex.sets.forEach((st) => {
                      vol += (Number(st.kg) || 0) * (Number(st.reps) || 0);
                    });
                    const b = bestSet(ex.sets);
                    return (
                      <div
                        key={`${ex.exId}-${idx}`}
                        className="flex items-center gap-2.5 border-t border-tg-border/20 px-3.5 py-2.5 first:border-t-0"
                      >
                        <ExThumb exId={ex.exId} size={28} />
                        <div className="min-w-0 flex-1">
                          <b className="block truncate text-[12.5px] font-semibold">{ex.name}</b>
                          <span className="mt-0.5 block text-[10.5px] tabular-nums text-tg-text-secondary">
                            {ex.sets.length} set{ex.sets.length === 1 ? '' : 's'} · {fmtKg(vol)} kg
                          </span>
                        </div>
                        {b && (
                          <span className="shrink-0 whitespace-nowrap rounded-full bg-tg-blue/10 px-2 py-0.5 text-[10px] font-bold tabular-nums text-tg-blue">
                            Best {(Number(b.kg) || 0) > 0 ? `${b.kg} kg` : 'BW'} × {b.reps}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={handleSaveWorkout}
                className="flex h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-tg-blue text-sm font-semibold text-white transition active:scale-[.99] active:opacity-90"
              >
                <Check size={16} /> Save workout
              </button>
              <button
                type="button"
                onClick={() => setSheet('discard')}
                className="flex h-[42px] w-full shrink-0 items-center justify-center gap-1.5 rounded-[14px] bg-tg-red/10 text-xs font-semibold text-tg-red transition active:scale-[.99]"
              >
                Discard workout
              </button>
            </div>
          </div>
        </>
      )}

      {sheet === 'detail' && detailEntry && (
        <>
          <div className="absolute inset-0 z-40 bg-black/60 animate-fade-in" onClick={closeSheet} />
          <div className="absolute inset-x-0 bottom-0 top-[72px] z-50 mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border-t border-tg-border/40 bg-tg-bg animate-slide-up">
            <div className="mx-auto mb-0.5 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-tg-text/20" />
            <div className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-1.5">
              <div className="min-w-0">
                <h2 className="flex items-center gap-1.5 text-base font-semibold">
                  <img src={FITNESS_ICON} alt="" className="h-[22px] w-[22px] shrink-0 rounded-[7px] object-cover" />
                  <span className="truncate">{detailEntry.name}</span>
                </h2>
                <p className="mt-0.5 text-[11px] text-tg-text-secondary">{fmtWhen(detailEntry.ts)}</p>
              </div>
              <button
                type="button"
                onClick={closeSheet}
                aria-label="Close"
                className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-tg-text/10 text-tg-text-secondary transition-transform active:scale-95"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto scrollbar-hide px-4 pb-6 pt-3.5">
              {(() => {
                const t = historyTotals(detailEntry);
                return (
                  <div className="grid shrink-0 grid-cols-3 gap-2">
                    <StatTile dot="bg-tg-blue" value={fmtMin(detailEntry.durationMin)} label="duration" />
                    <StatTile dot="bg-tg-green" value={String(t.sets)} label="sets" />
                    <StatTile dot="bg-amber-500" value={`${fmtKg(t.volume)} kg`} label="volume" />
                  </div>
                );
              })()}
              {detailEntry.exercises.map((ex, idx) => {
                const b = bestSet(ex.sets);
                return (
                  <div
                    key={`${ex.exId}-${idx}`}
                    className="flex shrink-0 flex-col gap-2 rounded-2xl border border-tg-border/40 bg-tg-surface px-3 pb-3 pt-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ExThumb exId={ex.exId} size={40} />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <b className="text-sm font-semibold">{ex.name}</b>
                        <span className="shrink-0 rounded-full bg-tg-blue/10 px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.02em] text-tg-blue">
                          {ex.muscle}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ex.sets.map((st, si) => {
                        const txt =
                          (Number(st.kg) || 0) > 0 ? `${st.kg} × ${st.reps}` : `BW × ${st.reps}`;
                        return (
                          <span
                            key={si}
                            className={`rounded-[9px] border px-2.5 py-1 text-[11.5px] font-semibold tabular-nums ${
                              st === b
                                ? 'border-tg-blue/40 bg-tg-blue/10 text-tg-blue'
                                : 'border-tg-border/50 bg-tg-bg text-tg-text-secondary'
                            }`}
                          >
                            {txt}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => handleRepeatWorkout(detailEntry.id)}
                className="flex h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-tg-blue text-sm font-semibold text-white transition active:scale-[.99] active:opacity-90"
              >
                <Play size={15} /> Start again
              </button>
              <button
                type="button"
                onClick={() => handleDeleteWorkout(detailEntry.id)}
                className={`flex h-[42px] w-full shrink-0 items-center justify-center gap-1.5 rounded-[14px] text-xs font-semibold text-tg-red transition active:scale-[.99] ${
                  confirmDeleteId === detailEntry.id ? 'bg-tg-red/15' : 'bg-tg-red/10'
                }`}
              >
                <Trash2 size={14} />
                {confirmDeleteId === detailEntry.id ? 'Tap again to delete' : 'Delete workout'}
              </button>
            </div>
          </div>
        </>
      )}

      {sheet === 'discard' && workout && (
        <>
          <div className="absolute inset-0 z-40 bg-black/60 animate-fade-in" onClick={closeSheet} />
          <div className="absolute inset-x-0 bottom-0 z-50 mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border-t border-tg-border/40 bg-tg-bg animate-slide-up">
            <div className="mx-auto mb-0.5 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-tg-text/20" />
            <div className="flex flex-col gap-2 px-4 pb-6 pt-2">
              <h2 className="text-base font-semibold">Discard this workout?</h2>
              <p className="text-xs leading-relaxed text-tg-text-secondary">
                Any sets you logged in this session will be lost.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={closeSheet}
                  className="flex h-[42px] flex-1 items-center justify-center rounded-[14px] border border-tg-border/55 bg-tg-surface text-xs font-semibold text-tg-text-secondary transition-transform active:scale-95"
                >
                  Keep training
                </button>
                <button
                  type="button"
                  onClick={handleDiscardWorkout}
                  className="flex h-[42px] flex-1 items-center justify-center rounded-[14px] bg-tg-red/15 text-xs font-semibold text-tg-red transition-transform active:scale-95"
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {pickerCtx && (
        <>
          <div className="absolute inset-0 z-[60] bg-black/60 animate-fade-in" onClick={resetPicker} />
          <div className="absolute inset-x-0 bottom-0 top-[104px] z-[70] mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border-t border-tg-border/40 bg-tg-bg animate-slide-up">
            <div className="mx-auto mb-0.5 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-tg-text/20" />
            <div className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-1.5">
              <div className="min-w-0">
                <h2 className="flex items-center gap-1.5 text-base font-semibold">
                  <Dumbbell size={16} className="text-tg-blue" /> Add exercise
                </h2>
                <p className="mt-0.5 text-[11px] leading-snug text-tg-text-secondary">{pickerCtxLabel}</p>
              </div>
              <button
                type="button"
                onClick={resetPicker}
                aria-label="Close"
                className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-tg-text/10 text-tg-text-secondary transition-transform active:scale-95"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mx-4 mb-2 flex h-[38px] shrink-0 items-center gap-2 rounded-xl border border-tg-border/45 bg-tg-surface px-3 text-tg-text-secondary">
              <Search size={15} />
              <input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search exercises"
                aria-label="Search exercises"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-tg-text outline-none placeholder:text-tg-text-secondary"
              />
            </div>
            <div className="flex shrink-0 gap-1.5 overflow-x-auto scrollbar-hide px-4 pb-2.5">
              {['All', ...MUSCLES].map((m) => (
                <button key={m} type="button" onClick={() => setPickerMuscle(m)} className={chipClass(pickerMuscle === m)}>
                  {m}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 gap-1.5 overflow-x-auto scrollbar-hide px-4 pb-2.5">
              {['All', 'Gym', 'Home'].map((p) => (
                <button key={p} type="button" onClick={() => setPickerPlace(p)} className={chipClass(pickerPlace === p)}>
                  {p === 'All' ? 'All places' : p}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide border-t border-tg-border/20">
              {showCreateCustom && (
                <button
                  type="button"
                  onClick={handlePickCustom}
                  className="flex w-full items-center gap-2.5 border-b border-tg-border/15 px-4 py-2.5 text-left active:bg-tg-text/5"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-tg-text/5 text-tg-text-secondary">
                    <Plus size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13px] font-semibold">Create “{pickerTrimmed}”</b>
                    <span className="mt-0.5 block text-[10.5px] text-tg-text-secondary">
                      Custom exercise · {pickerMuscle === 'All' ? 'Other' : pickerMuscle}
                    </span>
                  </span>
                  <Plus size={15} className="shrink-0 text-tg-text-hint" />
                </button>
              )}
              {pickerResults.map((ex: Exercise) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => handlePickExercise(ex)}
                  className="flex w-full items-center gap-2.5 border-b border-tg-border/15 px-4 py-2.5 text-left active:bg-tg-text/5"
                >
                  <ExThumb exId={ex.id} size={32} />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13px] font-semibold">{ex.name}</b>
                    <span className="mt-0.5 block text-[10.5px] text-tg-text-secondary">
                      {ex.equipment}
                      {ex.place === 'home' ? ' · Home' : ''}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-tg-blue/10 px-1.5 py-0.5 text-[9.5px] font-bold text-tg-blue">
                    {ex.muscle}
                  </span>
                  <Plus size={15} className="shrink-0 text-tg-text-hint" />
                </button>
              ))}
              {!showCreateCustom && pickerResults.length === 0 && (
                <p className="px-5 py-6 text-center text-[11.5px] leading-relaxed text-tg-text-secondary">
                  No exercises match that search. Type a name to create a custom one.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
