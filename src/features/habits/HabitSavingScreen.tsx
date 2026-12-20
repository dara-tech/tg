'use client';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhIcon, type PhIconName } from '@/components/icons/PhIcon';
import {
  getDailySavingTarget,
  getHabitRecentDays,
  toDateKey,
  useHabitSavingStore,
  type HabitFrequency,
  type HabitItem,
} from '@/store/habitSaving.store';
import {
  addMinutesToTime,
  defaultHabitReminderTime,
  habitReminderFrequencyText,
} from '@/services/habitReminderPlan';
import { requestHabitReminderPermission } from '@/services/habitReminder.service';
import {
  buildHabitContext,
  suggestHealthyHabits,
  type HabitCategory,
  type HabitContext,
  type HabitSuggestion,
} from '@/services/habitAi.service';
import { toast } from '@/components/ui/Toast';

const AI_FOCUS_OPTIONS: Array<{ label: string; icon: PhIconName }> = [
  { label: 'Better sleep', icon: 'Moon' },
  { label: 'More energy', icon: 'Lightning' },
  { label: 'Focus', icon: 'UserFocus' },
  { label: 'Save money', icon: 'CurrencyCircleDollar' },
  { label: 'Less screen time', icon: 'DeviceMobile' },
  { label: 'Eat better', icon: 'BowlFood' },
];

const CATEGORY_META: Record<HabitCategory, { icon: PhIconName; tone: string }> = {
  sleep: { icon: 'Moon', tone: 'bg-purple-500/15 text-purple-400' },
  hydration: { icon: 'Drop', tone: 'bg-sky-500/15 text-sky-400' },
  movement: { icon: 'Footprints', tone: 'bg-emerald-500/15 text-emerald-400' },
  nutrition: { icon: 'BowlFood', tone: 'bg-orange-500/15 text-orange-400' },
  focus: { icon: 'UserFocus', tone: 'bg-amber-500/15 text-amber-400' },
  money: { icon: 'CurrencyCircleDollar', tone: 'bg-emerald-500/15 text-emerald-400' },
  mind: { icon: 'Heart', tone: 'bg-pink-500/15 text-pink-400' },
  other: { icon: 'ListChecks', tone: 'bg-blue-500/15 text-blue-400' },
};

const CONTEXT_ROWS: Array<{
  key: 'routineLine' | 'savingLine' | 'calendarLine' | 'goalsLine';
  label: string;
  icon: PhIconName;
  tone: string;
}> = [
  { key: 'routineLine', label: 'Routine', icon: 'Repeat', tone: 'bg-blue-500/15 text-sky-400' },
  { key: 'savingLine', label: 'Saving plan', icon: 'CurrencyCircleDollar', tone: 'bg-emerald-500/15 text-emerald-400' },
  { key: 'calendarLine', label: 'Calendar', icon: 'CalendarBlank', tone: 'bg-purple-500/15 text-purple-400' },
  { key: 'goalsLine', label: 'Goals', icon: 'Target', tone: 'bg-amber-500/15 text-amber-400' },
];

const REMINDER_PRESETS: Array<{ label: string; time: string; icon: PhIconName }> = [
  { label: 'Morning', time: '07:00', icon: 'SunHorizon' },
  { label: 'Midday', time: '12:30', icon: 'Sun' },
  { label: 'Evening', time: '19:00', icon: 'Moon' },
  { label: 'Night', time: '21:30', icon: 'MoonStars' },
];

function ContextRow({
  icon,
  tone,
  label,
  value,
}: {
  icon: PhIconName;
  tone: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span className={`w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 ${tone}`}>
        <PhIcon name={icon} size={15} />
      </span>
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[11.5px] font-semibold text-tg-text leading-tight">{label}</span>
        <span className="text-[10.5px] text-tg-text-secondary truncate">{value}</span>
      </span>
    </div>
  );
}

export default function HabitSavingScreen() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'habits' | 'saving'>('habits');

  const habits = useHabitSavingStore((s) => s.habits);
  const savingGoals = useHabitSavingStore((s) => s.savingGoals);
  const addHabit = useHabitSavingStore((s) => s.addHabit);
  const addHabits = useHabitSavingStore((s) => s.addHabits);
  const toggleHabitDate = useHabitSavingStore((s) => s.toggleHabitDate);
  const setHabitReminder = useHabitSavingStore((s) => s.setHabitReminder);
  const removeHabitReminder = useHabitSavingStore((s) => s.removeHabitReminder);
  const deleteHabit = useHabitSavingStore((s) => s.deleteHabit);
  const addSavingGoal = useHabitSavingStore((s) => s.addSavingGoal);
  const updateSavingGoal = useHabitSavingStore((s) => s.updateSavingGoal);
  const addDeposit = useHabitSavingStore((s) => s.addDeposit);
  const withdrawFromGoal = useHabitSavingStore((s) => s.withdrawFromGoal);
  const deleteSavingGoal = useHabitSavingStore((s) => s.deleteSavingGoal);
  const [goalActionMode, setGoalActionMode] = useState<'add' | 'minus'>('add');
  const [editingGoal, setEditingGoal] = useState<{
    id: string;
    title: string;
    targetAmount: string;
    targetDate: string;
    monthlyAmount: string;
  } | null>(null);
  const [vvHeight, setVvHeight] = useState<number | null>(null);

  // AI suggestions sheet state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPhase, setAiPhase] = useState<'form' | 'loading' | 'results' | 'error'>('form');
  const [aiFocus, setAiFocus] = useState<string[]>([]);
  const [aiNote, setAiNote] = useState('');
  const [aiContext, setAiContext] = useState<HabitContext | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<HabitSuggestion[]>([]);
  const [aiSelected, setAiSelected] = useState<Set<number>>(new Set());
  const [aiError, setAiError] = useState('');
  const aiRequestRef = useRef(0);

  // Reminder sheet state
  const [reminderDraft, setReminderDraft] = useState<{
    habitId: string;
    time: string;
    followUp: boolean;
  } | null>(null);
  const [reminderSaving, setReminderSaving] = useState(false);
  const reminderHabit = reminderDraft
    ? habits.find((h) => h.id === reminderDraft.habitId) ?? null
    : null;

  useEffect(() => {
    if ((!editingGoal && !aiOpen) || typeof window === 'undefined' || !window.visualViewport) {
      setVvHeight(null);
      return;
    }
    const vv = window.visualViewport;
    const sync = () => setVvHeight(vv.height);
    sync();
    vv.addEventListener('resize', sync);
    return () => vv.removeEventListener('resize', sync);
  }, [editingGoal, aiOpen]);

  const todayKey = toDateKey(new Date());

  // New Habit form state
  const [habitTitle, setHabitTitle] = useState('');
  const [habitFreq, setHabitFreq] = useState<HabitFrequency>('daily');

  // New Saving Goal form state
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDate, setGoalDate] = useState(() =>
    toDateKey(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000))
  );

  const completedTodayCount = habits.filter((h) => h.completedDates.includes(todayKey)).length;
  const habitPct = habits.length ? Math.round((completedTodayCount / habits.length) * 100) : 0;
  const reminderCount = habits.filter((h) => h.reminder).length;

  const totalSaved = savingGoals.reduce((sum, g) => sum + g.currentAmount, 0);
  const totalTarget = savingGoals.reduce((sum, g) => sum + g.targetAmount, 0);

  const handleAddHabit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!habitTitle.trim()) {
      toast('Please enter a habit name', 'info');
      return;
    }
    addHabit(habitTitle.trim(), habitFreq);
    setHabitTitle('');
    toast('Habit added', 'success');
  };

  const openAiSheet = () => {
    aiRequestRef.current += 1;
    setAiContext(buildHabitContext());
    setAiPhase('form');
    setAiError('');
    setAiSuggestions([]);
    setAiSelected(new Set());
    setAiOpen(true);
  };

  const closeAiSheet = () => {
    aiRequestRef.current += 1;
    setAiOpen(false);
    setAiPhase('form');
  };

  const toggleFocus = (label: string) => {
    setAiFocus((prev) => (prev.includes(label) ? prev.filter((f) => f !== label) : [...prev, label]));
  };

  const runAiSuggest = async () => {
    const reqId = ++aiRequestRef.current;
    setAiPhase('loading');
    setAiError('');
    try {
      const ctx = buildHabitContext();
      setAiContext(ctx);
      const list = await suggestHealthyHabits({ focus: aiFocus, note: aiNote }, ctx);
      if (aiRequestRef.current !== reqId) return;
      setAiSuggestions(list);
      setAiSelected(new Set(list.map((_, i) => i)));
      setAiPhase('results');
    } catch (err) {
      if (aiRequestRef.current !== reqId) return;
      setAiError(err instanceof Error ? err.message : 'Could not get suggestions right now.');
      setAiPhase('error');
    }
  };

  const toggleSuggestion = (index: number) => {
    setAiSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const addSelectedSuggestions = () => {
    const picked = aiSuggestions.filter((_, i) => aiSelected.has(i));
    if (!picked.length) return;
    addHabits(
      picked.map((s) => ({ title: s.title, frequency: s.frequency, aiSuggested: true }))
    );
    closeAiSheet();
    toast(`Added ${picked.length} habit${picked.length === 1 ? '' : 's'}`, 'success');
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(goalTarget);
    if (!goalTitle.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast('Enter a valid title and target amount', 'info');
      return;
    }
    addSavingGoal(goalTitle.trim(), amount, goalDate || todayKey);
    setGoalTitle('');
    setGoalTarget('');
    setShowAddGoal(false);
    toast('Saving goal created', 'success');
  };

  const openReminderSheet = (habit: HabitItem) => {
    setReminderDraft({
      habitId: habit.id,
      time: habit.reminder?.time ?? defaultHabitReminderTime(habit.frequency),
      followUp: habit.reminder?.followUp ?? false,
    });
    setReminderSaving(false);
  };

  const closeReminderSheet = () => {
    if (reminderSaving) return;
    setReminderDraft(null);
  };

  const setReminderTime = (time: string) => {
    setReminderDraft((d) => (d ? { ...d, time } : d));
  };

  const toggleReminderFollowUp = () => {
    setReminderDraft((d) => (d ? { ...d, followUp: !d.followUp } : d));
  };

  const handleSaveReminder = async () => {
    if (!reminderDraft || reminderSaving) return;
    const habit = habits.find((h) => h.id === reminderDraft.habitId);
    if (!habit) {
      setReminderDraft(null);
      return;
    }
    const { time, followUp } = reminderDraft;
    setReminderSaving(true);
    const permission = await requestHabitReminderPermission();
    setHabitReminder(habit.id, { time, followUp });
    setReminderSaving(false);
    setReminderDraft(null);
    const freq = habit.frequency === 'weekdays' ? 'weekdays' : 'daily';
    if (permission === 'denied') {
      toast('Reminder saved · enable notifications in Settings', 'info');
    } else if (permission === 'unavailable') {
      toast('Reminder saved · alerts unavailable on this device', 'info');
    } else {
      toast(`Reminder set · ${time} ${freq}`, 'success');
    }
  };

  const handleRemoveReminder = () => {
    if (!reminderDraft) return;
    removeHabitReminder(reminderDraft.habitId);
    setReminderDraft(null);
    toast('Reminder removed', 'info');
  };

  const focusLabel = aiFocus
    .map((f) => f.toLowerCase())
    .slice(0, 2)
    .join(', ');
  const aiHeader =
    aiPhase === 'results'
      ? {
          title: 'Your healthy habits',
          sub: focusLabel
            ? `Based on your context & focus on ${focusLabel}`
            : 'Based on your routine, saving plan & calendar',
        }
      : aiPhase === 'loading'
        ? {
            title: 'Suggest healthy habits',
            sub: focusLabel
              ? `Based on your context & focus on ${focusLabel}`
              : 'Based on your routine, saving plan & calendar',
          }
        : aiPhase === 'error'
          ? { title: 'Suggest healthy habits', sub: 'Something went wrong' }
          : { title: 'Suggest healthy habits', sub: 'Small habits that fit your real routine' };
  const isKeyError = /api key missing/i.test(aiError);
  const showKeyHint = isKeyError && !/settings/i.test(aiError);

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg overflow-hidden select-none">
      {/* Header (iOS / Telegram Navigation Bar) */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative flex items-center justify-between px-3 h-12">
          <button
            type="button"
            onClick={() => navigate('/tools')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all z-10 cursor-pointer"
            aria-label="Back to Tools"
          >
            <PhIcon name="CaretLeft" size={19} />
          </button>

          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[15px] font-bold text-tg-text">Habit &amp; Saving</span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/calendar')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-blue flex items-center justify-center active:scale-95 transition-all z-10 cursor-pointer"
            aria-label="Open Calendar"
            title="Open Calendar"
          >
            <PhIcon name="CalendarBlank" size={17} />
          </button>
        </div>
      </header>

      {/* Segmented Tab Switcher */}
      <div className="shrink-0 w-full px-3.5 pt-3 pb-2">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-tg-surface border border-tg-border/30">
          <button
            type="button"
            onClick={() => setTab('habits')}
            className={`py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
              tab === 'habits'
                ? 'bg-tg-bg-secondary text-tg-blue'
                : 'text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <PhIcon name="ListChecks" size={15} />
            <span>Daily Habits</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('saving')}
            className={`py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
              tab === 'saving'
                ? 'bg-tg-bg-secondary text-tg-blue'
                : 'text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <PhIcon name="PiggyBank" size={15} />
            <span>Saving Plan</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="w-full px-3.5 pb-8 pt-1 space-y-3">
          {tab === 'habits' ? (
            <>
              {/* Today's Progress Card */}
              <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-tg-text">Today&apos;s Progress</span>
                  <span className="text-xs font-bold text-tg-blue font-mono">
                    {completedTodayCount}/{habits.length} ({habitPct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-tg-surface overflow-hidden">
                  <div
                    className="h-full bg-tg-blue rounded-full transition-all duration-300"
                    style={{ width: `${habitPct}%` }}
                  />
                </div>
                <p className="text-[10.5px] text-tg-text-hint font-medium">
                  {habits.length
                    ? 'Tick a habit each time you complete it today.'
                    : 'Add or suggest habits to start tracking today.'}
                </p>
              </div>

              {/* AI Healthy Habits Card */}
              <button
                type="button"
                onClick={openAiSheet}
                className="w-full rounded-[18px] p-3 flex items-center gap-3 text-left border border-tg-blue/25 bg-gradient-to-br from-tg-blue/20 to-purple-500/10 active:scale-[0.99] transition-transform"
              >
                <span className="w-10 h-10 rounded-[13px] bg-gradient-to-br from-[#2496FF] to-[#0A6BE0] text-white flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(10,132,255,0.28)]">
                  <PhIcon name="ListPlus" size={20} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-bold text-tg-text tracking-tight">
                    Healthy habits for you
                  </span>
                  <span className="block text-[10.5px] text-tg-text-secondary mt-0.5 leading-snug">
                    Built from your routine, saving plan, calendar &amp; focus.
                  </span>
                </span>
                <span className="h-8 px-3 rounded-full bg-tg-blue text-white text-[11.5px] font-bold flex items-center shrink-0">
                  Suggest
                </span>
              </button>

              {/* Quick Add Habit */}
              <form onSubmit={handleAddHabit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  placeholder="New habit (e.g. Stretch 5 min)..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-tg-bg-secondary border border-tg-border/40 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                />
                <select
                  value={habitFreq}
                  onChange={(e) => setHabitFreq(e.target.value as HabitFrequency)}
                  className="px-2.5 py-2.5 rounded-xl bg-tg-bg-secondary border border-tg-border/40 text-xs text-tg-text focus:outline-none focus:border-tg-blue"
                >
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                </select>
                <button
                  type="submit"
                  onClick={(e) => {
                    e.preventDefault();
                    handleAddHabit();
                  }}
                  className="w-9 h-9 rounded-xl bg-tg-blue text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
                  aria-label="Add habit"
                >
                  <PhIcon name="Plus" size={15} />
                </button>
              </form>

              {/* Habits List */}
              {habits.length === 0 ? (
                <div className="flex flex-col items-center justify-center pt-6 pb-10 px-6 text-center space-y-4">
                  <div className="w-[68px] h-[68px] rounded-[21px] bg-gradient-to-br from-[#2496FF] to-[#0A6BE0] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(10,132,255,0.26)]">
                    <PhIcon name="ListChecks" size={32} />
                  </div>
                  <div className="space-y-1.5 max-w-xs">
                    <h2 className="text-base font-bold text-tg-text">No Daily Habits Yet</h2>
                    <p className="text-xs text-tg-text-hint leading-relaxed">
                      Start small. Add a habit yourself, or let AI suggest a few healthy ones from your
                      routine, goals and calendar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openAiSheet}
                    className="h-10 px-4 rounded-full bg-tg-blue text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <PhIcon name="ListPlus" size={15} />
                    <span>Suggest healthy habits</span>
                  </button>
                  <span className="text-[11.5px] font-semibold text-tg-text-secondary">
                    or type one above
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between px-1 pt-1">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-tg-text-secondary">
                      Your habits
                    </span>
                    <span className="text-[10px] font-semibold text-tg-text-hint">
                      {habits.length} · {completedTodayCount} done today
                      {reminderCount > 0
                        ? ` · ${reminderCount} reminder${reminderCount === 1 ? '' : 's'}`
                        : ''}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {habits.map((h) => {
                      const done = h.completedDates.includes(todayKey);
                      const recentDays = getHabitRecentDays(h.completedDates, 7, new Date());
                      const recentCount = recentDays.filter(Boolean).length;
                      const createdToday = toDateKey(new Date(h.createdAt)) === todayKey;
                      return (
                        <div
                          key={h.id}
                          onClick={() => toggleHabitDate(h.id, todayKey)}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                            done
                              ? 'bg-tg-blue/10 border-tg-blue/40'
                              : 'bg-tg-bg-secondary border-tg-border/30 hover:border-tg-border/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                done
                                  ? 'bg-tg-blue border-tg-blue text-white'
                                  : 'border-tg-text-hint/50 bg-transparent'
                              }`}
                            >
                              {done && <PhIcon name="Check" size={12} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-sm font-medium truncate ${
                                  done ? 'line-through text-tg-text-secondary' : 'text-tg-text'
                                }`}
                              >
                                {h.title}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-tg-text-hint">
                                <span className="capitalize font-medium">{h.frequency}</span>
                                <span>·</span>
                                <span>
                                  {createdToday && recentCount === 0
                                    ? 'just added'
                                    : `${recentCount} of last 7 days`}
                                </span>
                                {h.aiSuggested && (
                                  <span className="inline-flex items-center h-[17px] px-1.5 rounded-full text-[9px] font-bold tracking-wide bg-purple-500/15 text-purple-300">
                                    Suggested
                                  </span>
                                )}
                                {h.reminder && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openReminderSheet(h);
                                    }}
                                    className="inline-flex items-center gap-1 h-[18px] px-1.5 rounded-full text-[9px] font-bold tracking-wide bg-tg-blue/15 text-sky-400 border border-tg-blue/25 tabular-nums active:scale-95 transition-transform"
                                    title="Edit reminder"
                                    aria-label={`Edit reminder at ${h.reminder.time}`}
                                  >
                                    <PhIcon name="Bell" size={10} />
                                    <span>{h.reminder.time}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-[3.5px]" title="Last 7 days">
                              {recentDays.map((on, i) => (
                                <span
                                  key={i}
                                  className={`w-[5px] h-[5px] rounded-full ${
                                    on ? 'bg-tg-blue' : 'bg-tg-surface'
                                  } ${
                                    i === 6
                                      ? done
                                        ? 'ring-[1.5px] ring-tg-blue/80'
                                        : 'ring-[1.5px] ring-tg-text-hint/60'
                                      : ''
                                  }`}
                                />
                              ))}
                            </div>
                            {!h.reminder && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openReminderSheet(h);
                                }}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-tg-text-hint hover:text-sky-400 hover:bg-tg-blue/10 active:bg-tg-blue/15 transition-colors shrink-0"
                                title="Remind me"
                                aria-label="Set reminder"
                              >
                                <PhIcon name="Bell" size={15} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteHabit(h.id);
                              }}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-tg-text-hint hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                              aria-label="Delete habit"
                            >
                              <PhIcon name="Trash" size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Total Saving Summary (shown when goals exist) */}
              {savingGoals.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-tg-text-hint font-medium">Total Saved Across Goals</p>
                    <p className="text-lg font-bold text-tg-text font-mono">
                      ${totalSaved.toLocaleString()}
                      <span className="text-xs text-tg-text-hint font-normal">
                        {' '}
                        / ${totalTarget.toLocaleString()}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddGoal((v) => !v)}
                    className="px-3 py-1.5 rounded-full bg-tg-blue text-white text-xs font-semibold flex items-center gap-1 active:scale-95 transition-transform"
                  >
                    <PhIcon name="Plus" size={14} />
                    <span>New Goal</span>
                  </button>
                </div>
              )}

              {/* Add Goal Form */}
              {showAddGoal && (
                <form
                  onSubmit={handleAddGoal}
                  className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-blue/30 space-y-2.5 animate-fade-in"
                >
                  <p className="text-xs font-semibold text-tg-text">Create Saving Goal</p>
                  <input
                    type="text"
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                    placeholder="Goal name (e.g. New Laptop, Trip)"
                    className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/40 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={goalTarget}
                      onChange={(e) => setGoalTarget(e.target.value)}
                      placeholder="Target ($)"
                      className="w-full min-w-0 h-10 px-3 rounded-xl bg-tg-surface border border-tg-border/40 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                    />
                    <input
                      type="date"
                      value={goalDate}
                      onChange={(e) => setGoalDate(e.target.value)}
                      className="w-full min-w-0 appearance-none h-10 px-3 rounded-xl bg-tg-surface border border-tg-border/40 text-xs text-tg-text focus:outline-none focus:border-tg-blue"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddGoal(false)}
                      className="px-3 py-1.5 rounded-lg text-xs text-tg-text-secondary hover:bg-tg-surface"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-tg-blue text-white text-xs font-semibold"
                    >
                      Save Goal
                    </button>
                  </div>
                </form>
              )}

              {/* Saving Goals List */}
              <div className="space-y-2.5">
                {savingGoals.length === 0 && !showAddGoal ? (
                  <div className="flex flex-col items-center justify-center py-12 px-6 text-center space-y-4">
                    <div className="w-20 h-20 rounded-3xl bg-tg-surface border border-tg-border/40 flex items-center justify-center overflow-hidden">
                      <img
                        src="/icons/habit-saving.jpg"
                        alt="Saving Plan"
                        className="w-14 h-14 rounded-2xl object-contain"
                      />
                    </div>
                    <div className="space-y-1.5 max-w-xs">
                      <h2 className="text-base font-bold text-tg-text">No Saving Goals Yet</h2>
                      <p className="text-xs text-tg-text-hint leading-relaxed">
                        Set a target amount and date to automatically calculate your daily saving plan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddGoal(true)}
                      className="px-5 py-2.5 rounded-full bg-tg-blue text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform"
                    >
                      <PhIcon name="Plus" size={15} />
                      <span>Create Saving Goal</span>
                    </button>
                  </div>
                ) : (
                  savingGoals.map((g) => {
                    const pct = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
                    const dailyTarget = getDailySavingTarget(g);
                    return (
                      <div
                        key={g.id}
                        className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <PhIcon name="Target" size={14} className="text-tg-blue shrink-0" />
                              <h3 className="text-sm font-bold text-tg-text truncate">{g.title}</h3>
                            </div>
                            <p className="text-[11px] text-tg-text-hint mt-0.5">
                              Target: {g.targetDate}
                              {g.monthlyAmount ? ` · $${g.monthlyAmount}/mo` : ''} ·{' '}
                              {dailyTarget > 0 ? (
                                <span className="text-tg-blue font-semibold">${dailyTarget}/day needed</span>
                              ) : (
                                <span className="text-emerald-500 font-semibold">Goal reached!</span>
                              )}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingGoal({
                                  id: g.id,
                                  title: g.title,
                                  targetAmount: String(g.targetAmount),
                                  targetDate: g.targetDate,
                                  monthlyAmount: g.monthlyAmount ? String(g.monthlyAmount) : '',
                                })
                              }
                              className="w-7 h-7 rounded-full flex items-center justify-center text-tg-text-hint hover:text-tg-blue hover:bg-tg-blue/10 transition-colors"
                              aria-label="Edit goal"
                            >
                              <PhIcon name="PencilSimple" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSavingGoal(g.id)}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-tg-text-hint hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                              aria-label="Delete goal"
                            >
                              <PhIcon name="Trash" size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="font-bold text-tg-text">${g.currentAmount.toLocaleString()}</span>
                            <span className="text-tg-text-hint">
                              ${g.targetAmount.toLocaleString()} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-tg-surface overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {/* Quick Deposit / Withdraw Buttons */}
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setGoalActionMode((m) => (m === 'add' ? 'minus' : 'add'))}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold active:scale-95 transition-all shrink-0 ${
                              goalActionMode === 'minus'
                                ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                                : 'bg-tg-blue/15 text-tg-blue border border-tg-blue/30'
                            }`}
                            title="Toggle Add / Minus"
                          >
                            {goalActionMode === 'minus' ? '−' : '+'}
                          </button>
                          {[5, 10, 20, 50].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => {
                                if (goalActionMode === 'minus') {
                                  withdrawFromGoal(g.id, amt, todayKey);
                                  toast(`Removed -$${amt} from ${g.title}`, 'info');
                                } else {
                                  addDeposit(g.id, amt, todayKey);
                                  toast(`Saved +$${amt} to ${g.title}`, 'success');
                                }
                              }}
                              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold active:scale-95 transition-all ${
                                goalActionMode === 'minus'
                                  ? 'bg-tg-surface hover:bg-rose-500/15 hover:text-rose-500 text-tg-text'
                                  : 'bg-tg-surface hover:bg-tg-blue/15 hover:text-tg-blue text-tg-text'
                              }`}
                            >
                              {goalActionMode === 'minus' ? `-$${amt}` : `+$${amt}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* AI Healthy Habits Sheet */}
      {aiOpen && (
        <div
          className="fixed inset-x-0 top-0 z-50 flex flex-col justify-end"
          style={vvHeight ? { height: `${vvHeight}px` } : { bottom: 0 }}
        >
          <button
            type="button"
            aria-label="Close habit suggestions"
            onClick={closeAiSheet}
            className="absolute inset-0 bg-black/60"
          />
          <div className="relative w-full max-h-[90%] flex flex-col bg-tg-bg-secondary rounded-t-[26px] border-t border-tg-border/25 overflow-hidden">
            <div className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-tg-text-hint/40 shrink-0" />
            <div className="flex items-center justify-between gap-3 px-4 pt-2 pb-2.5 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-tg-text tracking-tight">{aiHeader.title}</h2>
                <p className="text-[11px] text-tg-text-secondary mt-0.5">{aiHeader.sub}</p>
              </div>
              <button
                type="button"
                onClick={closeAiSheet}
                className="w-[30px] h-[30px] rounded-full bg-tg-surface flex items-center justify-center text-tg-text-secondary shrink-0"
                aria-label="Close suggestions"
              >
                <PhIcon name="X" size={15} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 space-y-3">
              {aiPhase === 'form' && aiContext && (
                <>
                  <div className="rounded-2xl bg-tg-surface/60 border border-tg-border/25 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                        Your context
                      </span>
                      <span className="flex items-center gap-1 text-[9.5px] font-semibold text-tg-text-hint">
                        <PhIcon name="LockSimple" size={11} />
                        on-device summary
                      </span>
                    </div>
                    {CONTEXT_ROWS.map((row) => (
                      <ContextRow
                        key={row.key}
                        icon={row.icon}
                        tone={row.tone}
                        label={row.label}
                        value={aiContext[row.key]}
                      />
                    ))}
                  </div>

                  <div>
                    <div className="flex items-center justify-between px-0.5 pb-1.5">
                      <span className="text-[10.5px] font-semibold text-tg-text-secondary">
                        What do you want to improve?
                      </span>
                      <span className="text-[10px] text-tg-text-hint">optional</span>
                    </div>
                    <input
                      type="text"
                      value={aiNote}
                      onChange={(e) => setAiNote(e.target.value)}
                      maxLength={160}
                      placeholder="e.g. sleep earlier, more energy"
                      className="w-full h-[42px] px-3 rounded-[13px] bg-tg-surface border border-tg-border/25 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {AI_FOCUS_OPTIONS.map(({ label, icon: FocusIcon }) => {
                      const on = aiFocus.includes(label);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => toggleFocus(label)}
                          className={`h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                            on
                              ? 'bg-tg-blue/15 text-sky-400 border-tg-blue/40'
                              : 'bg-tg-surface text-tg-text border-transparent'
                          }`}
                        >
                          <PhIcon name={FocusIcon} size={12} />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {aiPhase === 'loading' && (
                <div className="flex flex-col items-center gap-3.5 pt-1 pb-1">
                  <div className="w-9 h-9 rounded-full border-[3px] border-tg-surface border-t-tg-blue animate-spin" />
                  <div className="text-center space-y-1">
                    <p className="text-[13.5px] font-bold text-tg-text">
                      Finding small habits that fit you…
                    </p>
                    <p className="text-[11px] text-tg-text-secondary">Usually takes a few seconds</p>
                  </div>
                  <div className="w-full space-y-2 pt-1">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-tg-text-secondary">
                      <PhIcon name="CheckCircle" size={16} className="text-emerald-400 shrink-0" />
                      <span>Read your routine &amp; goals</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-medium text-tg-text-secondary">
                      <PhIcon name="CheckCircle" size={16} className="text-emerald-400 shrink-0" />
                      <span>Checked your saving plan &amp; calendar</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-tg-text">
                      <PhIcon name="ArrowsClockwise" size={16} className="text-tg-blue animate-spin shrink-0" />
                      <span>Writing 4 small, specific habits</span>
                    </div>
                  </div>
                  <div className="w-full h-[74px] rounded-2xl bg-tg-surface/60 animate-pulse" />
                  <div className="w-full h-16 rounded-2xl bg-tg-surface/40 animate-pulse" />
                </div>
              )}

              {aiPhase === 'error' && (
                <div className="flex flex-col items-center text-center gap-3 py-6 px-3">
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
                    <PhIcon name="WarningCircle" size={26} />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-sm font-bold text-tg-text">Couldn&apos;t suggest habits</p>
                    <p className="text-xs text-tg-text-secondary leading-relaxed break-words whitespace-pre-line max-h-40 overflow-y-auto">
                      {aiError || 'Something went wrong. Try again.'}
                    </p>
                    {showKeyHint && (
                      <p className="text-[11px] text-tg-text-hint leading-relaxed">
                        Open Settings → AI keys to add your Gemini API key, then try again.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {aiPhase === 'results' && (
                <>
                  <p className="text-[11px] text-tg-text-secondary leading-snug px-0.5">
                    Pick the ones that feel doable. Start with{' '}
                    <span className="text-sky-400 font-semibold">1–2</span> — you can always add more
                    later.
                  </p>
                  <div className="space-y-2">
                    {aiSuggestions.map((s, i) => {
                      const selected = aiSelected.has(i);
                      const meta = CATEGORY_META[s.category] ?? CATEGORY_META.other;
                      const CatIcon = meta.icon;
                      return (
                        <button
                          key={`${s.title}-${i}`}
                          type="button"
                          onClick={() => toggleSuggestion(i)}
                          className={`w-full flex gap-2.5 p-3 rounded-2xl border text-left transition-colors ${
                            selected
                              ? 'bg-tg-blue/10 border-tg-blue/40'
                              : 'bg-tg-surface border-tg-border/15'
                          }`}
                        >
                          <span
                            className={`w-[38px] h-[38px] rounded-[13px] flex items-center justify-center shrink-0 ${meta.tone}`}
                          >
                            <PhIcon name={CatIcon} size={19} />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-[13px] font-semibold text-tg-text leading-tight">
                              {s.title}
                            </span>
                            <span className="flex items-center flex-wrap gap-x-1.5 mt-1 text-[10px] font-semibold text-tg-text-secondary">
                              <span className="capitalize">{s.frequency}</span>
                              <span className="text-tg-text-hint">·</span>
                              <span>{s.timeOfDay}</span>
                              <span className="text-tg-text-hint">·</span>
                              <span className="text-tg-blue">{s.goal}</span>
                            </span>
                            {s.why && (
                              <span className="block mt-1.5 text-[11px] leading-snug text-tg-text-secondary">
                                {s.why}
                              </span>
                            )}
                          </span>
                          <span
                            className={`w-[22px] h-[22px] rounded-full border flex items-center justify-center mt-1 shrink-0 transition-colors ${
                              selected
                                ? 'bg-tg-blue border-tg-blue text-white'
                                : 'border-tg-text-hint/50 text-transparent'
                            }`}
                          >
                            <PhIcon name="Check" size={12} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {aiPhase === 'form' && (
              <div className="shrink-0 px-4 pt-2.5 pb-5 space-y-2.5 border-t border-tg-border/15">
                <button
                  type="button"
                  onClick={() => void runAiSuggest()}
                  className="w-full h-11 rounded-2xl bg-tg-blue text-white text-[13px] font-bold flex items-center justify-center gap-2 active:scale-[0.985] transition-transform"
                >
                  <PhIcon name="ListPlus" size={17} />
                  <span>Suggest 4 habits</span>
                </button>
                <p className="flex items-start justify-center gap-1.5 text-[10px] leading-relaxed text-tg-text-hint px-2">
                  <PhIcon name="LockSimple" size={12} className="mt-px shrink-0" />
                  <span>
                    Only this short summary is sent — chats, notes, photos and transactions stay on your
                    device.
                  </span>
                </p>
              </div>
            )}

            {aiPhase === 'results' && (
              <div className="shrink-0 px-4 pt-2 pb-5 space-y-2 border-t border-tg-border/15">
                <button
                  type="button"
                  onClick={() => void runAiSuggest()}
                  className="w-full flex items-center justify-center gap-1.5 py-1 text-[11.5px] font-semibold text-sky-400"
                >
                  <PhIcon name="ArrowsClockwise" size={13} />
                  <span>Suggest different ones</span>
                </button>
                <button
                  type="button"
                  onClick={addSelectedSuggestions}
                  disabled={aiSelected.size === 0}
                  className={`w-full h-11 rounded-2xl bg-tg-blue text-white text-[13px] font-bold flex items-center justify-center gap-2 transition-opacity ${
                    aiSelected.size === 0 ? 'opacity-40' : 'active:scale-[0.985]'
                  }`}
                >
                  <PhIcon name="Plus" size={15} />
                  <span>
                    {aiSelected.size === 0
                      ? 'Select at least 1'
                      : `Add ${aiSelected.size} habit${aiSelected.size === 1 ? '' : 's'}`}
                  </span>
                </button>
              </div>
            )}

            {aiPhase === 'error' && (
              <div className="shrink-0 px-4 pt-2.5 pb-5 space-y-2 border-t border-tg-border/15">
                <button
                  type="button"
                  onClick={() => void runAiSuggest()}
                  className="w-full h-11 rounded-2xl bg-tg-blue text-white text-[13px] font-bold flex items-center justify-center gap-2 active:scale-[0.985] transition-transform"
                >
                  <PhIcon name="ArrowsClockwise" size={15} />
                  <span>Try again</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAiPhase('form')}
                  className="w-full py-1 text-[11.5px] font-semibold text-tg-text-secondary"
                >
                  Back to context
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Remind me at… Sheet */}
      {reminderDraft && reminderHabit && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <button
            type="button"
            aria-label="Close reminder"
            onClick={closeReminderSheet}
            className="absolute inset-0 bg-black/60 animate-fade-in"
          />
          <div className="relative w-full max-h-[90%] flex flex-col bg-tg-bg-secondary rounded-t-[26px] border-t border-tg-border/25 overflow-hidden animate-slide-up">
            <div className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-tg-text-hint/40 shrink-0" />
            <div className="flex items-center justify-between gap-3 px-4 pt-2 pb-2.5 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-tg-text tracking-tight">Remind me at…</h2>
                <p className="text-[11px] text-tg-text-secondary mt-0.5 truncate">
                  {reminderHabit.title} ·{' '}
                  {reminderHabit.frequency === 'weekdays' ? 'Weekdays' : 'Daily'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReminderSheet}
                className="w-[30px] h-[30px] rounded-full bg-tg-surface flex items-center justify-center text-tg-text-secondary shrink-0"
                aria-label="Close reminder"
              >
                <PhIcon name="X" size={15} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 space-y-3">
              <div className="rounded-[18px] bg-tg-surface/60 border border-tg-border/25 px-3 pt-3.5 pb-3 flex flex-col items-center gap-3">
                <div className="flex items-center justify-center gap-3 w-full">
                  <button
                    type="button"
                    onClick={() => setReminderTime(addMinutesToTime(reminderDraft.time, -15))}
                    className="w-10 h-10 rounded-full bg-tg-surface flex items-center justify-center text-tg-text shrink-0 active:scale-90 transition-transform"
                    aria-label="15 minutes earlier"
                  >
                    <PhIcon name="Minus" size={16} />
                  </button>
                  <div className="text-center min-w-[120px]">
                    <div className="text-[40px] font-bold tracking-[-0.03em] leading-none tabular-nums text-tg-text">
                      {reminderDraft.time}
                    </div>
                    <span className="block text-[10px] font-semibold text-tg-text-hint mt-1.5">
                      Tap ± to adjust 15 min
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReminderTime(addMinutesToTime(reminderDraft.time, 15))}
                    className="w-10 h-10 rounded-full bg-tg-surface flex items-center justify-center text-tg-text shrink-0 active:scale-90 transition-transform"
                    aria-label="15 minutes later"
                  >
                    <PhIcon name="Plus" size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 w-full">
                  {REMINDER_PRESETS.map((preset) => {
                    const active = reminderDraft.time === preset.time;
                    return (
                      <button
                        key={preset.time}
                        type="button"
                        onClick={() => setReminderTime(preset.time)}
                        className={`rounded-xl px-0.5 pt-2 pb-[7px] flex flex-col items-center gap-[3px] text-[9.5px] font-semibold border transition-colors ${
                          active
                            ? 'bg-tg-blue/15 border-tg-blue/40 text-sky-400'
                            : 'bg-tg-surface border-transparent text-tg-text-secondary'
                        }`}
                      >
                        <PhIcon
                          name={preset.icon}
                          size={15}
                          className={`mb-px ${active ? 'text-sky-400' : 'text-tg-text-secondary'}`}
                        />
                        <span>{preset.label}</span>
                        <b
                          className={`text-[11.5px] font-bold tabular-nums tracking-[-0.01em] ${
                            active ? 'text-sky-100' : 'text-tg-text'
                          }`}
                        >
                          {preset.time}
                        </b>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl bg-tg-surface/60 border border-tg-border/25 overflow-hidden">
                <div className="flex items-center gap-2.5 px-3 py-2.5">
                  <span className="w-[30px] h-[30px] rounded-[10px] bg-tg-blue/15 text-sky-400 flex items-center justify-center shrink-0">
                    <PhIcon name="Repeat" size={15} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <b className="block text-[12.5px] font-semibold text-tg-text tracking-tight">
                      Repeat
                    </b>
                    <span className="block text-[10.5px] text-tg-text-secondary mt-0.5">
                      {reminderHabit.frequency === 'weekdays' ? 'Weekdays · Mon–Fri' : 'Every day'}
                    </span>
                  </span>
                  <span className="shrink-0 text-[9px] font-bold text-tg-text-secondary bg-tg-surface rounded-full px-2 py-[3px]">
                    Follows habit
                  </span>
                </div>
                <div className="border-t border-tg-border/15 flex items-center gap-2.5 px-3 py-2.5">
                  <span className="w-[30px] h-[30px] rounded-[10px] bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <PhIcon name="BellRinging" size={15} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <b className="block text-[12.5px] font-semibold text-tg-text tracking-tight">
                      Follow-up nudge
                    </b>
                    <span className="block text-[10.5px] text-tg-text-secondary mt-0.5 leading-snug">
                      Remind once more 30 min later if not ticked off
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reminderDraft.followUp}
                    aria-label="Follow-up nudge"
                    onClick={toggleReminderFollowUp}
                    className={`relative w-11 h-[27px] rounded-full shrink-0 border transition-colors ${
                      reminderDraft.followUp
                        ? 'bg-tg-blue border-transparent'
                        : 'bg-tg-surface border-tg-border/25'
                    }`}
                  >
                    <span
                      className={`absolute top-[2px] left-[2px] w-[21px] h-[21px] rounded-full bg-white shadow-sm transition-transform ${
                        reminderDraft.followUp ? 'translate-x-[17px]' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2 px-3 py-2.5 rounded-[14px] bg-tg-blue/10 border border-tg-blue/20 text-[11px] leading-relaxed text-tg-text-secondary">
                <PhIcon name="Bell" size={13} className="text-tg-blue mt-px shrink-0" />
                <span>
                  You’ll be notified{' '}
                  <b className="font-semibold text-tg-text">
                    {habitReminderFrequencyText(reminderHabit.frequency)}
                  </b>{' '}
                  at <b className="font-semibold text-tg-text">{reminderDraft.time}</b>.
                  {reminderDraft.followUp && (
                    <>
                      {' '}
                      If it’s not ticked off, a nudge arrives at{' '}
                      <b className="font-semibold text-tg-text">
                        {addMinutesToTime(reminderDraft.time, 30)}
                      </b>
                      .
                    </>
                  )}
                </span>
              </div>

              {reminderHabit.reminder && (
                <button
                  type="button"
                  onClick={handleRemoveReminder}
                  className="w-full h-[42px] rounded-[14px] flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/20 active:scale-[0.985] transition-transform"
                >
                  <PhIcon name="Trash" size={14} />
                  <span>Remove reminder</span>
                </button>
              )}
            </div>

            <div className="shrink-0 px-4 pt-2.5 pb-5 space-y-2.5 border-t border-tg-border/15">
              <button
                type="button"
                onClick={() => void handleSaveReminder()}
                disabled={reminderSaving}
                className="w-full h-11 rounded-2xl bg-tg-blue text-white text-[13px] font-bold flex items-center justify-center gap-2 active:scale-[0.985] transition-transform disabled:opacity-50"
              >
                <PhIcon name="Bell" size={15} />
                <span>
                  {reminderSaving
                    ? 'Saving…'
                    : reminderHabit.reminder
                      ? 'Save reminder'
                      : 'Set reminder'}
                </span>
              </button>
              <p className="flex items-start justify-center gap-1.5 text-[10px] leading-relaxed text-tg-text-hint px-2">
                <PhIcon name="DeviceMobile" size={12} className="mt-px shrink-0" />
                <span>Sent as a local notification on this device — no server needed.</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {editingGoal && (
        <div
          className="fixed inset-x-0 top-0 z-50 bg-tg-bg text-tg-text flex flex-col"
          style={vvHeight ? { height: `${vvHeight}px` } : { bottom: 0 }}
        >
          <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setEditingGoal(null)}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center"
              aria-label="Back"
            >
              <PhIcon name="CaretLeft" size={20} />
            </button>
            <h3 className="text-sm font-bold">Update Saving Goal</h3>
            <div className="w-9" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const tAmt = parseFloat(editingGoal.targetAmount);
              const mAmt = parseFloat(editingGoal.monthlyAmount);
              if (!editingGoal.title.trim() || !Number.isFinite(tAmt) || tAmt <= 0) return;
              updateSavingGoal(editingGoal.id, {
                title: editingGoal.title.trim(),
                targetAmount: tAmt,
                targetDate: editingGoal.targetDate || `${new Date().getFullYear()}-12-31`,
                monthlyAmount: Number.isFinite(mAmt) && mAmt > 0 ? mAmt : undefined,
              });
              setEditingGoal(null);
            }}
            className="flex-1 overflow-y-auto p-4 space-y-3"
          >
            <input
              type="text"
              value={editingGoal.title}
              onChange={(e) => setEditingGoal({ ...editingGoal, title: e.target.value })}
              placeholder="Goal title"
              className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={editingGoal.targetAmount}
                onChange={(e) => setEditingGoal({ ...editingGoal, targetAmount: e.target.value })}
                placeholder="Target Amount ($)"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
              <input
                type="number"
                value={editingGoal.monthlyAmount}
                onChange={(e) => setEditingGoal({ ...editingGoal, monthlyAmount: e.target.value })}
                placeholder="Monthly Save ($/mo)"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={editingGoal.targetDate}
                onChange={(e) => setEditingGoal({ ...editingGoal, targetDate: e.target.value })}
                className="flex-1 bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setEditingGoal({
                    ...editingGoal,
                    targetDate: `${new Date().getFullYear()}-12-31`,
                  })
                }
                className="px-3 py-2 rounded-xl bg-tg-blue/10 text-tg-blue text-xs font-semibold shrink-0 active:scale-95 transition-transform"
              >
                End of Year
              </button>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
            >
              Save Goal
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
