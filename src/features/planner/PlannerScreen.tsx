'use client';

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Plus,
  Sparkles,
  Target,
  Trash2,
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

const EST_OPTIONS = [15, 30, 45, 60, 90, 120];

export default function PlannerScreen() {
  const navigate = useNavigate();

  const goals = usePlannerStore((s) => s.goals);
  const tasks = usePlannerStore((s) => s.tasks);
  const sessions = usePlannerStore((s) => s.sessions);
  const settings = usePlannerStore((s) => s.settings);
  const addGoal = usePlannerStore((s) => s.addGoal);
  const removeGoal = usePlannerStore((s) => s.removeGoal);
  const addTask = usePlannerStore((s) => s.addTask);
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  const removeTask = usePlannerStore((s) => s.removeTask);
  const replaceTasksForGoal = usePlannerStore((s) => s.replaceTasksForGoal);
  const setGoalSessions = usePlannerStore((s) => s.setGoalSessions);
  const clearGoalSessions = usePlannerStore((s) => s.clearGoalSessions);
  const updateSettings = usePlannerStore((s) => s.updateSettings);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newGoalOpen, setNewGoalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalWhy, setGoalWhy] = useState('');
  const [goalDeadline, setGoalDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateKey(d);
  });

  const [taskDraft, setTaskDraft] = useState('');
  const [taskEst, setTaskEst] = useState(30);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    if (!newGoalOpen) {
      setKeyboardInset(0);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      setKeyboardInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [newGoalOpen]);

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

  const handleCreateGoal = () => {
    if (!goalTitle.trim()) {
      toast('Enter a goal title first', 'error');
      return;
    }
    if (!goalDeadline) {
      toast('Pick a deadline for this goal', 'error');
      return;
    }
    const goal = addGoal({ title: goalTitle, why: goalWhy, deadline: goalDeadline });
    setGoalTitle('');
    setGoalWhy('');
    setNewGoalOpen(false);
    setSelectedId(goal.id);
    toast('Goal created', 'success');
  };

  const handleBreakdown = async (goal: PlannerGoal) => {
    const existing = tasks.filter((t) => t.goalId === goal.id);
    if (existing.length > 0 && !window.confirm('Replace the current task list with an AI breakdown?')) {
      return;
    }
    setAiBusy(true);
    setAiError(null);
    try {
      const items = await breakdownGoalWithAI({
        title: goal.title,
        why: goal.why,
        deadline: goal.deadline,
      });
      removePlannerEventsForTasks(existing.map((t) => t.id));
      replaceTasksForGoal(goal.id, items);
      toast(`${items.length} tasks generated`, 'success');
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
    const pending = tasks.filter((t) => t.goalId === goal.id);
    if (pending.length === 0) {
      toast('Add or generate tasks first', 'error');
      return;
    }
    const { sessions: planned, overflowMinutes } = buildSchedule(pending, goal.deadline, settings);
    setGoalSessions(goal.id, planned);
    syncPlannerGoalToCalendar(goal, pending, planned);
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

  const renderGoalChip = (goal: PlannerGoal) => {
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

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => {
              if (selectedGoal) setSelectedId(null);
              else navigate('/tools');
            }}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label={selectedGoal ? 'Back to goals' : 'Back to Tools'}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>
        <h1 className="text-[17px] font-bold text-center truncate">
          {selectedGoal ? selectedGoal.title : 'Planner'}
        </h1>
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setNewGoalOpen(true)}
            className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform shadow-sm"
            aria-label="New goal"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide p-4 pb-24 md:pb-6">
        {!selectedGoal ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {goals.length} active goal{goals.length === 1 ? '' : 's'}
                </p>
                <p className="text-[11px] text-tg-text-secondary">
                  Break goals into tasks, then auto-schedule them into your Calendar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/calendar')}
                className="ml-auto shrink-0 text-[11px] font-semibold text-tg-blue flex items-center gap-0.5"
              >
                Calendar
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {goals.length === 0 ? (
              <div className="rounded-2xl bg-tg-surface border border-dashed border-tg-border/30 p-8 text-center space-y-3">
                <Target className="w-8 h-8 text-tg-text-hint mx-auto" />
                <p className="text-sm font-semibold">No goals yet</p>
                <p className="text-xs text-tg-text-secondary max-w-xs mx-auto">
                  Create a goal with a deadline — AI breaks it into tasks and the planner fills your calendar.
                </p>
                <button
                  type="button"
                  onClick={() => setNewGoalOpen(true)}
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
                      className="w-full text-left rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-3 hover:border-tg-blue/40 transition-colors active:scale-[0.99]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{goal.title}</p>
                          {goal.why && (
                            <p className="text-[11px] text-tg-text-secondary truncate mt-0.5">{goal.why}</p>
                          )}
                        </div>
                        {renderGoalChip(goal)}
                      </div>
                      <div className="h-1.5 rounded-full bg-tg-border/20 overflow-hidden">
                        <div className="h-full rounded-full bg-tg-blue" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-tg-text-secondary">
                        <span>
                          {done}/{goalTasks.length} tasks · {pct}%
                        </span>
                        <span className="flex items-center gap-1">
                          <CalendarDays className="w-3.5 h-3.5" />
                          {scheduled} session{scheduled === 1 ? '' : 's'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{selectedGoal.title}</p>
                  {selectedGoal.why && (
                    <p className="text-[11px] text-tg-text-secondary mt-0.5">{selectedGoal.why}</p>
                  )}
                </div>
                {renderGoalChip(selectedGoal)}
              </div>
              <div className="h-1.5 rounded-full bg-tg-border/20 overflow-hidden">
                <div className="h-full rounded-full bg-tg-blue" style={{ width: `${stats.pct}%` }} />
              </div>
              <div className="flex items-center justify-between text-[11px] text-tg-text-secondary">
                <span>
                  {stats.done}/{stats.total} tasks done · {formatDuration(stats.totalMinutes)} total
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDuration(stats.scheduledMinutes)} scheduled
                </span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleBreakdown(selectedGoal)}
                  disabled={aiBusy}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiBusy ? 'Breaking down…' : 'AI breakdown'}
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

            {aiError && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-rose-500">AI breakdown failed</p>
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

            <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-3">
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
                <p className="text-xs text-tg-text-secondary py-2">
                  No tasks yet. Let AI break this goal down, or add one below.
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

            <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-3">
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
              <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-2">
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

      {newGoalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 overflow-y-auto"
          style={{ paddingBottom: keyboardInset > 0 ? keyboardInset + 12 : undefined }}
          onClick={() => setNewGoalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[min(80dvh,640px)] overflow-y-auto rounded-3xl bg-tg-bg border border-tg-border/20 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl scrollbar-hide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">New goal</h2>
              <button
                type="button"
                onClick={() => setNewGoalOpen(false)}
                className="w-8 h-8 rounded-full bg-tg-surface border border-tg-border/20 flex items-center justify-center text-tg-text-secondary"
                aria-label="Close"
              >
                <Plus className="w-4 h-4 rotate-45" />
              </button>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Goal title (e.g., Finish thesis chapter)"
                className="w-full bg-tg-surface border border-tg-border/30 rounded-xl px-3 py-2.5 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue scroll-mt-4"
              />
              <textarea
                value={goalWhy}
                onChange={(e) => setGoalWhy(e.target.value)}
                placeholder="Why does it matter? (optional — helps the AI)"
                rows={2}
                className="w-full resize-none bg-tg-surface border border-tg-border/30 rounded-xl px-3 py-2.5 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
              />
              <div className="space-y-1">
                <span className="text-[11px] text-tg-text-secondary">Deadline</span>
                <input
                  type="date"
                  value={goalDeadline}
                  min={toDateKey(new Date())}
                  onChange={(e) => setGoalDeadline(e.target.value)}
                  className="w-full bg-tg-surface border border-tg-border/30 rounded-xl px-3 py-2.5 text-sm text-tg-text focus:outline-none focus:border-tg-blue"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setNewGoalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-tg-surface border border-tg-border/20 text-sm font-semibold text-tg-text-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateGoal}
                className="flex-1 py-2.5 rounded-xl bg-tg-blue text-white text-sm font-semibold active:scale-95 transition-transform"
              >
                Create goal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
