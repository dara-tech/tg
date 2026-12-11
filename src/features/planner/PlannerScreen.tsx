'use client';

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Plus,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import {
  usePlannerStore,
  type PlannerGoal,
  type PlannerTask,
} from '@/store/planner.store';
import { breakdownGoalWithAI } from '@/services/plannerAi.service';
import { buildSchedule, sessionEndTime } from '@/services/plannerSchedule.service';
import {
  removePlannerEventsForTasks,
  setPlannerTaskEventsCompleted,
  syncPlannerGoalToCalendar,
} from '@/services/plannerCalendar.service';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysUntil(dateKey: string): number {
  const target = new Date(`${dateKey}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / 86_400_000);
}

function formatDeadline(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatSessionDate(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function ProgressRing({ pct, size = 44 }: { pct: number; size?: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" className="stroke-tg-border/25" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="stroke-tg-blue"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, pct)) / 100)}
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-bold text-tg-text tabular-nums"
        style={{ fontSize: size <= 44 ? 10 : 12 }}
      >
        {pct}%
      </span>
    </div>
  );
}

const EST_OPTIONS = [15, 30, 45, 60, 90, 120];
const QUICK_DAYS = [3, 7, 14, 30];

export default function PlannerScreen() {
  const navigate = useNavigate();

  const goals = usePlannerStore((s) => s.goals);
  const tasks = usePlannerStore((s) => s.tasks);
  const sessions = usePlannerStore((s) => s.sessions);
  const settings = usePlannerStore((s) => s.settings);
  const addGoal = usePlannerStore((s) => s.addGoal);
  const updateGoal = usePlannerStore((s) => s.updateGoal);
  const removeGoal = usePlannerStore((s) => s.removeGoal);
  const addTask = usePlannerStore((s) => s.addTask);
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  const removeTask = usePlannerStore((s) => s.removeTask);
  const replaceTasksForGoal = usePlannerStore((s) => s.replaceTasksForGoal);
  const setGoalSessions = usePlannerStore((s) => s.setGoalSessions);
  const clearGoalSessions = usePlannerStore((s) => s.clearGoalSessions);
  const updateSettings = usePlannerStore((s) => s.updateSettings);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [goalTitle, setGoalTitle] = useState('');
  const [goalWhy, setGoalWhy] = useState('');
  const [goalDeadline, setGoalDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateKey(d);
  });
  const [people, setPeople] = useState<string[]>([]);
  const [peopleDraft, setPeopleDraft] = useState('');

  const [taskDraft, setTaskDraft] = useState('');
  const [taskEst, setTaskEst] = useState(30);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const selectedGoal = useMemo(
    () => goals.find((g) => g.id === selectedId) ?? null,
    [goals, selectedId]
  );
  const selectedTasks = useMemo(
    () =>
      selectedGoal
        ? tasks.filter((t) => t.goalId === selectedGoal.id).sort((a, b) => a.order - b.order)
        : [],
    [tasks, selectedGoal]
  );
  const selectedSessions = useMemo(
    () =>
      selectedGoal
        ? sessions
            .filter((s) => s.goalId === selectedGoal.id)
            .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        : [],
    [sessions, selectedGoal]
  );

  const stats = useMemo(() => {
    const done = selectedTasks.filter((t) => t.done).length;
    const totalMinutes = selectedTasks.reduce((acc, t) => acc + t.estMinutes, 0);
    const scheduledMinutes = selectedSessions.reduce((acc, s) => acc + s.minutes, 0);
    return {
      done,
      total: selectedTasks.length,
      totalMinutes,
      scheduledMinutes,
      pct: selectedTasks.length ? Math.round((done / selectedTasks.length) * 100) : 0,
    };
  }, [selectedTasks, selectedSessions]);

  const overview = useMemo(() => {
    const done = tasks.filter((t) => t.done).length;
    const scheduledMinutes = sessions.reduce((acc, s) => acc + s.minutes, 0);
    return { done, total: tasks.length, scheduledMinutes };
  }, [tasks, sessions]);

  const resetCreateForm = () => {
    setGoalTitle('');
    setGoalWhy('');
    setPeople([]);
    setPeopleDraft('');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setGoalDeadline(toDateKey(d));
  };

  const handleCreateGoal = () => {
    if (!goalTitle.trim()) {
      toast('Enter a goal title first', 'error');
      return;
    }
    if (!goalDeadline) {
      toast('Pick a deadline for this goal', 'error');
      return;
    }
    const goal = addGoal({ title: goalTitle, why: goalWhy, deadline: goalDeadline, people });
    resetCreateForm();
    setCreating(false);
    setSelectedId(goal.id);
    toast('Goal created', 'success');
  };

  const addPerson = () => {
    const name = peopleDraft.trim();
    if (!name) return;
    if (people.some((p) => p.toLowerCase() === name.toLowerCase())) {
      setPeopleDraft('');
      return;
    }
    setPeople((prev) => [...prev, name]);
    setPeopleDraft('');
  };

  const applyQuickDeadline = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setGoalDeadline(toDateKey(d));
  };

  const handleBreakdown = async (goal: PlannerGoal) => {
    const existing = tasks.filter((t) => t.goalId === goal.id);
    if (existing.length > 0 && !window.confirm('Replace the current task list with an AI plan?')) {
      return;
    }
    setAiBusy(true);
    setAiError(null);
    try {
      const result = await breakdownGoalWithAI({
        title: goal.title,
        why: goal.why,
        deadline: goal.deadline,
        people: goal.people,
      });
      removePlannerEventsForTasks(existing.map((t) => t.id));
      replaceTasksForGoal(goal.id, result.tasks);
      if (result.context) updateGoal(goal.id, { context: result.context });
      toast(`${result.tasks.length} tasks${result.context ? ' + context' : ''} generated`, 'success');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddTask = (goal: PlannerGoal) => {
    if (!taskDraft.trim()) return;
    addTask(goal.id, taskDraft, taskEst);
    setTaskDraft('');
  };

  const handleToggleTask = (task: PlannerTask) => {
    toggleTask(task.id);
    setPlannerTaskEventsCompleted(task.id, !task.done);
  };

  const handleRemoveTask = (task: PlannerTask) => {
    removePlannerEventsForTasks([task.id]);
    removeTask(task.id);
  };

  const handleSchedule = (goal: PlannerGoal) => {
    const goalTasks = tasks.filter((t) => t.goalId === goal.id);
    if (goalTasks.length === 0) {
      toast('Add or generate tasks first', 'error');
      return;
    }
    const { sessions: planned, overflowMinutes } = buildSchedule(goalTasks, goal.deadline, settings);
    setGoalSessions(goal.id, planned);
    syncPlannerGoalToCalendar(goal, goalTasks, planned);
    if (overflowMinutes > 0) {
      toast(
        `${planned.length} sessions added to Calendar · ${formatDuration(overflowMinutes)} falls after the deadline`,
        'info'
      );
    } else {
      toast(`${planned.length} sessions added to Calendar`, 'success');
    }
  };

  const handleClearSchedule = (goal: PlannerGoal) => {
    clearGoalSessions(goal.id);
    removePlannerEventsForTasks(tasks.filter((t) => t.goalId === goal.id).map((t) => t.id));
    toast('Schedule cleared');
  };

  const handleDeleteGoal = (goal: PlannerGoal) => {
    if (!window.confirm(`Delete "${goal.title}" with all its tasks?`)) return;
    removePlannerEventsForTasks(tasks.filter((t) => t.goalId === goal.id).map((t) => t.id));
    removeGoal(goal.id);
    setSelectedId(null);
    toast('Goal deleted');
  };

  const copyAiError = async () => {
    if (!aiError) return;
    try {
      await navigator.clipboard.writeText(aiError);
      toast('Error copied', 'success');
    } catch {
      toast('Copy failed — select the text manually', 'error');
    }
  };

  const deadlineChip = (goal: PlannerGoal) => {
    const left = daysUntil(goal.deadline);
    const urgent = left <= 2;
    return (
      <span
        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
          urgent
            ? 'bg-rose-500/10 text-rose-500 border-rose-500/25'
            : 'bg-tg-blue/10 text-tg-blue border-tg-blue/20'
        }`}
      >
        {formatDeadline(goal.deadline)}
        {left >= 0 ? ` · ${left === 0 ? 'today' : `${left}d left`}` : ' · overdue'}
      </span>
    );
  };

  const peopleChips = (list?: string[]) =>
    list && list.length > 0 ? (
      <div className="flex flex-wrap gap-1.5">
        {list.map((p) => (
          <span
            key={p}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[10px] font-semibold"
          >
            <Users className="w-3 h-3" />
            {p}
          </span>
        ))}
      </div>
    ) : null;

  const headerTitle = creating ? 'New goal' : selectedGoal ? selectedGoal.title : 'Planner';

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => {
              if (creating) setCreating(false);
              else if (selectedGoal) setSelectedId(null);
              else navigate('/tools');
            }}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label={creating ? 'Cancel new goal' : selectedGoal ? 'Back to goals' : 'Back to Tools'}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>
        <h1 className="text-[17px] font-bold text-center truncate">{headerTitle}</h1>
        <div className="flex items-center justify-end">
          {creating ? (
            <button
              type="button"
              onClick={handleCreateGoal}
              className="px-3 py-1.5 rounded-full bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
            >
              Create
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setCreating(true);
              }}
              className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform shadow-sm"
              aria-label="New goal"
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide">
        {creating ? (
          <div className="max-w-lg mx-auto p-4 pb-24 md:pb-8 space-y-6">
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-tg-text-secondary">
                Goal
              </label>
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="What do you want to achieve?"
                className="w-full bg-tg-surface border border-tg-border/25 rounded-2xl px-4 py-3.5 text-[15px] text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue scroll-mt-24"
              />
              <textarea
                value={goalWhy}
                onChange={(e) => setGoalWhy(e.target.value)}
                placeholder="Why does it matter? (optional — the AI uses it)"
                rows={3}
                className="w-full resize-none bg-tg-surface border border-tg-border/25 rounded-2xl px-4 py-3 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue scroll-mt-24"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-tg-text-secondary flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Plan with
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={peopleDraft}
                  onChange={(e) => setPeopleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addPerson();
                    }
                  }}
                  placeholder="Add a person — partner, friend, colleague"
                  className="flex-1 bg-tg-surface border border-tg-border/25 rounded-2xl px-4 py-3 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                />
                <button
                  type="button"
                  onClick={addPerson}
                  className="px-4 py-3 rounded-2xl bg-tg-blue/10 text-tg-blue text-xs font-semibold active:scale-95 transition-transform"
                >
                  Add
                </button>
              </div>
              {people.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {people.map((p) => (
                    <span
                      key={p}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-tg-blue/10 text-tg-blue text-[11px] font-semibold"
                    >
                      {p}
                      <button
                        type="button"
                        onClick={() => setPeople((prev) => prev.filter((x) => x !== p))}
                        className="w-4 h-4 rounded-full bg-tg-blue/15 flex items-center justify-center"
                        aria-label={`Remove ${p}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-tg-text-secondary">
                Deadline
              </label>
              <input
                type="date"
                value={goalDeadline}
                min={toDateKey(new Date())}
                onChange={(e) => setGoalDeadline(e.target.value)}
                className="w-full bg-tg-surface border border-tg-border/25 rounded-2xl px-4 py-3 text-sm text-tg-text focus:outline-none focus:border-tg-blue"
              />
              <div className="flex gap-1.5">
                {QUICK_DAYS.map((d) => {
                  const target = new Date();
                  target.setDate(target.getDate() + d);
                  const key = toDateKey(target);
                  const active = key === goalDeadline;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => applyQuickDeadline(d)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                        active
                          ? 'bg-tg-blue text-white border-tg-blue'
                          : 'bg-tg-surface text-tg-text-secondary border-tg-border/25'
                      }`}
                    >
                      +{d}d
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-tg-blue/5 border border-tg-blue/15 p-3.5 flex gap-2.5">
              <Bot className="w-4 h-4 text-tg-blue shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed text-tg-text-secondary">
                After creating, tap <span className="font-semibold text-tg-text">AI plan</span> — the
                AI writes a strategy context aligned with this goal and the people involved, then
                splits it into scheduleable tasks.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCreateGoal}
              className="w-full py-3.5 rounded-2xl bg-tg-blue text-white text-sm font-semibold active:scale-[0.99] transition-transform"
            >
              Create goal
            </button>
          </div>
        ) : !selectedGoal ? (
          <div className="p-4 space-y-4">
            <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 flex items-center gap-4">
              <ProgressRing
                pct={overview.total ? Math.round((overview.done / overview.total) * 100) : 0}
                size={52}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {goals.length} active goal{goals.length === 1 ? '' : 's'}
                </p>
                <p className="text-[11px] text-tg-text-secondary mt-0.5">
                  {overview.done}/{overview.total} tasks done ·{' '}
                  {formatDuration(overview.scheduledMinutes)} scheduled
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/calendar')}
                className="shrink-0 w-9 h-9 rounded-full bg-tg-bg/70 border border-tg-border/20 flex items-center justify-center text-tg-text-secondary active:scale-95 transition-transform"
                aria-label="Open Calendar"
              >
                <CalendarDays className="w-4 h-4" />
              </button>
            </div>

            {goals.length === 0 ? (
              <div className="rounded-[26px] bg-tg-surface border border-dashed border-tg-border/30 p-8 text-center space-y-3">
                <Target className="w-8 h-8 text-tg-text-hint mx-auto" />
                <p className="text-sm font-semibold">No goals yet</p>
                <p className="text-xs text-tg-text-secondary max-w-xs mx-auto">
                  Create a goal with a deadline — AI plans the context and tasks, and the planner
                  fills your calendar.
                </p>
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="px-4 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
                >
                  Create your first goal
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {goals.map((goal) => {
                  const goalTasks = tasks.filter((t) => t.goalId === goal.id);
                  const done = goalTasks.filter((t) => t.done).length;
                  const pct = goalTasks.length ? Math.round((done / goalTasks.length) * 100) : 0;
                  const scheduled = sessions.filter((s) => s.goalId === goal.id).length;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => setSelectedId(goal.id)}
                      className="w-full text-left rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 hover:border-tg-blue/40 transition-colors active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold truncate flex-1">{goal.title}</p>
                            {deadlineChip(goal)}
                          </div>
                          {goal.why && (
                            <p className="text-[11px] text-tg-text-secondary truncate">{goal.why}</p>
                          )}
                          {peopleChips(goal.people)}
                          <div className="flex items-center gap-3 text-[11px] text-tg-text-secondary pt-0.5">
                            <span>
                              {done}/{goalTasks.length} tasks
                            </span>
                            <span className="flex items-center gap-1">
                              <CalendarDays className="w-3.5 h-3.5" />
                              {scheduled} session{scheduled === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                        <ProgressRing pct={pct} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-lg mx-auto p-4 space-y-3.5 pb-24 md:pb-8">
            <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[15px] font-bold leading-snug">{selectedGoal.title}</p>
                  {selectedGoal.why && (
                    <p className="text-[11px] text-tg-text-secondary leading-relaxed">
                      {selectedGoal.why}
                    </p>
                  )}
                  {peopleChips(selectedGoal.people)}
                </div>
                <ProgressRing pct={stats.pct} size={52} />
              </div>
              <div className="flex items-center justify-between">
                {deadlineChip(selectedGoal)}
                <span className="text-[11px] text-tg-text-secondary">
                  {formatDuration(stats.scheduledMinutes)} scheduled · {formatDuration(stats.totalMinutes)} total
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => handleBreakdown(selectedGoal)}
                  disabled={aiBusy}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform disabled:opacity-50"
                >
                  <Bot className="w-3.5 h-3.5" />
                  {aiBusy ? 'Planning…' : 'AI plan'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSchedule(selectedGoal)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-tg-blue/10 text-tg-blue text-xs font-semibold active:scale-95 transition-transform"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Auto-schedule
                </button>
                {selectedSessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleClearSchedule(selectedGoal)}
                    className="px-3 py-2 rounded-xl bg-tg-bg/60 border border-tg-border/20 text-xs font-semibold text-tg-text-secondary"
                  >
                    Clear schedule
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteGoal(selectedGoal)}
                  className="ml-auto w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center active:scale-95 transition-transform"
                  aria-label="Delete goal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {selectedGoal.context && (
              <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-2">
                <div className="flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-tg-blue" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-tg-blue">
                    AI context
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-tg-text-secondary whitespace-pre-wrap">
                  {selectedGoal.context}
                </p>
              </div>
            )}

            {aiError && (
              <div className="rounded-[26px] border border-rose-500/30 bg-rose-500/5 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-rose-500">AI plan failed</p>
                  <button
                    type="button"
                    onClick={copyAiError}
                    className="flex items-center gap-1 text-[11px] font-semibold text-rose-500"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>
                <pre className="text-[11px] leading-relaxed text-rose-500/90 whitespace-pre-wrap break-words font-mono">
                  {aiError}
                </pre>
              </div>
            )}

            <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
                  Tasks
                </h2>
                <span className="text-[11px] text-tg-text-hint">
                  {settings.workStartHour}:00–{settings.workEndHour}:00 ·{' '}
                  {formatDuration(settings.dailyCapMinutes)}/day
                </span>
              </div>

              {selectedTasks.length === 0 ? (
                <p className="text-xs text-tg-text-secondary py-1">
                  No tasks yet. Run AI plan for a context-aligned breakdown, or add one below.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {selectedTasks.map((task) => {
                    const taskSessions = selectedSessions.filter((s) => s.taskId === task.id);
                    const next = taskSessions[0];
                    return (
                      <div
                        key={task.id}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl bg-tg-bg/60 border border-tg-border/10"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task)}
                          aria-label={task.done ? 'Mark task not done' : 'Mark task done'}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            task.done
                              ? 'bg-tg-blue border-tg-blue text-white'
                              : 'border-tg-border/40 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs font-medium truncate ${
                              task.done ? 'line-through text-tg-text-hint' : ''
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-[10px] text-tg-text-hint mt-0.5 flex items-center gap-2">
                            <span>{formatDuration(task.estMinutes)}</span>
                            {next && (
                              <span className="flex items-center gap-0.5 text-tg-blue">
                                <Clock className="w-3 h-3" />
                                {formatSessionDate(next.date)} {next.time}
                                {taskSessions.length > 1 ? ` +${taskSessions.length - 1}` : ''}
                              </span>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveTask(task)}
                          className="w-7 h-7 rounded-lg text-tg-text-hint hover:text-rose-500 flex items-center justify-center shrink-0"
                          aria-label="Remove task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={taskDraft}
                  onChange={(e) => setTaskDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTask(selectedGoal);
                  }}
                  placeholder="Add a task…"
                  className="flex-1 bg-tg-bg/60 border border-tg-border/30 rounded-xl px-3 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                />
                <select
                  value={taskEst}
                  onChange={(e) => setTaskEst(Number(e.target.value))}
                  className="bg-tg-bg/60 border border-tg-border/30 rounded-xl px-2 py-2 text-xs text-tg-text focus:outline-none focus:border-tg-blue"
                  aria-label="Estimated minutes"
                >
                  {EST_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {formatDuration(m)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleAddTask(selectedGoal)}
                  className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
                  Schedule window
                </h2>
                <button
                  type="button"
                  onClick={() => handleSchedule(selectedGoal)}
                  className="text-[11px] font-semibold text-tg-blue"
                >
                  Re-plan
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-tg-text-hint">Start</span>
                  <select
                    value={settings.workStartHour}
                    onChange={(e) => updateSettings({ workStartHour: Number(e.target.value) })}
                    className="w-full bg-tg-bg/60 border border-tg-border/30 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-tg-blue"
                  >
                    {[6, 7, 8, 9, 10, 11, 12].map((h) => (
                      <option key={h} value={h}>
                        {pad(h)}:00
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-tg-text-hint">End</span>
                  <select
                    value={settings.workEndHour}
                    onChange={(e) => updateSettings({ workEndHour: Number(e.target.value) })}
                    className="w-full bg-tg-bg/60 border border-tg-border/30 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-tg-blue"
                  >
                    {[14, 15, 16, 17, 18, 19, 20, 21, 22, 23].map((h) => (
                      <option key={h} value={h}>
                        {pad(h)}:00
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-tg-text-hint">Per day</span>
                  <select
                    value={settings.dailyCapMinutes}
                    onChange={(e) => updateSettings({ dailyCapMinutes: Number(e.target.value) })}
                    className="w-full bg-tg-bg/60 border border-tg-border/30 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-tg-blue"
                  >
                    {[60, 120, 180, 240, 300].map((m) => (
                      <option key={m} value={m}>
                        {formatDuration(m)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {selectedSessions.length > 0 && (
              <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
                    Scheduled sessions
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate('/calendar')}
                    className="text-[11px] font-semibold text-tg-blue flex items-center gap-0.5"
                  >
                    Open Calendar
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {selectedSessions.slice(0, 10).map((session) => {
                    const task = selectedTasks.find((t) => t.id === session.taskId);
                    return (
                      <div
                        key={session.id}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-tg-bg/60 border border-tg-border/10"
                      >
                        <span className="w-16 shrink-0 text-[10px] font-semibold text-tg-blue">
                          {formatSessionDate(session.date)}
                        </span>
                        <span className="w-20 shrink-0 text-[10px] text-tg-text-secondary tabular-nums">
                          {session.time}–{sessionEndTime(session)}
                        </span>
                        <span className="text-xs truncate flex-1">{task?.title ?? 'Task'}</span>
                        <span className="text-[10px] text-tg-text-hint shrink-0">
                          {formatDuration(session.minutes)}
                        </span>
                      </div>
                    );
                  })}
                  {selectedSessions.length > 10 && (
                    <p className="text-[10px] text-tg-text-hint pt-1">
                      +{selectedSessions.length - 10} more in Calendar
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
