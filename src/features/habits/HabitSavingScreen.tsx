'use client';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Calendar,
  Check,
  Flame,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  Pencil,
  X,
} from 'lucide-react';
import { StreakRoadmap } from './StreakRoadmap';
import {
  getDailySavingTarget,
  getHabitStreak,
  toDateKey,
  useHabitSavingStore,
  type HabitFrequency,
} from '@/store/habitSaving.store';
import { toast } from '@/components/ui/Toast';

export default function HabitSavingScreen() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'habits' | 'saving'>('habits');

  const habits = useHabitSavingStore((s) => s.habits);
  const savingGoals = useHabitSavingStore((s) => s.savingGoals);
  const addHabit = useHabitSavingStore((s) => s.addHabit);
  const toggleHabitDate = useHabitSavingStore((s) => s.toggleHabitDate);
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

  useEffect(() => {
    if (!editingGoal || typeof window === 'undefined' || !window.visualViewport) {
      setVvHeight(null);
      return;
    }
    const vv = window.visualViewport;
    const sync = () => setVvHeight(vv.height);
    sync();
    vv.addEventListener('resize', sync);
    return () => vv.removeEventListener('resize', sync);
  }, [editingGoal]);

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

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg overflow-hidden select-none">
      {/* Header (iOS / Telegram Navigation Bar) */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative flex items-center justify-between px-3 h-12">
          <button
            type="button"
            onClick={() => navigate('/tools')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10 cursor-pointer"
            aria-label="Back to Tools"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[15px] font-bold text-tg-text">Habit &amp; Saving</span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/calendar')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-blue flex items-center justify-center active:scale-95 transition-all shadow-xs z-10 cursor-pointer"
            aria-label="Open Calendar"
            title="Open Calendar"
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Segmented Tab Switcher */}
      <div className="shrink-0 max-w-2xl w-full mx-auto px-3.5 pt-3 pb-2">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-tg-surface border border-tg-border/30">
          <button
            type="button"
            onClick={() => setTab('habits')}
            className={`py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
              tab === 'habits'
                ? 'bg-tg-bg-secondary text-tg-blue shadow-xs'
                : 'text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Daily Habits</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('saving')}
            className={`py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
              tab === 'saving'
                ? 'bg-tg-bg-secondary text-tg-blue shadow-xs'
                : 'text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <PiggyBank className="w-3.5 h-3.5" />
            <span>Saving Plan</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-2xl w-full mx-auto px-3.5 pb-8 space-y-3">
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
            </div>

            {/* Quick Add Habit */}
            <form onSubmit={handleAddHabit} className="flex items-center gap-2">
              <input
                type="text"
                value={habitTitle}
                onChange={(e) => setHabitTitle(e.target.value)}
                placeholder="New daily habit (e.g. Drink 2L water)..."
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
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {/* Habits List */}
            <div className="space-y-2">
              {habits.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-6 text-center space-y-4">
                  <div className="w-20 h-20 rounded-3xl bg-tg-surface border border-tg-border/40 flex items-center justify-center shadow-sm overflow-hidden">
                    <img
                      src="/icons/habit-saving.jpg"
                      alt="Daily Habits"
                      className="w-14 h-14 rounded-2xl object-contain"
                    />
                  </div>
                  <div className="space-y-1.5 max-w-xs">
                    <h2 className="text-base font-bold text-tg-text">No Daily Habits Yet</h2>
                    <p className="text-xs text-tg-text-hint leading-relaxed">
                      Build consistent daily routines and track your streaks. Your habits sync automatically with your Calendar.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <StreakRoadmap
                    bestStreak={Math.max(0, ...habits.map((h) => getHabitStreak(h.completedDates)))}
                  />
                  {habits.map((h) => {
                  const done = h.completedDates.includes(todayKey);
                  const streak = getHabitStreak(h.completedDates);
                  return (
                    <div
                      key={h.id}
                      onClick={() => toggleHabitDate(h.id, todayKey)}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                        done
                          ? 'bg-tg-blue/10 border-tg-blue/40'
                          : 'bg-tg-bg-secondary border-tg-border/30 hover:border-tg-border/60'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            done
                              ? 'bg-tg-blue border-tg-blue text-white'
                              : 'border-tg-text-hint/50 bg-transparent'
                          }`}
                        >
                          {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium truncate ${
                              done ? 'line-through text-tg-text-secondary' : 'text-tg-text'
                            }`}
                          >
                            {h.title}
                          </p>
                          <div className="flex items-center gap-2 text-[10.5px] text-tg-text-hint">
                            <span className="capitalize">{h.frequency}</span>
                            {streak > 0 && (
                              <span className="text-amber-500 font-semibold flex items-center gap-0.5">
                                <Flame className="w-3 h-3" />
                                {streak}d streak
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteHabit(h.id);
                        }}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-tg-text-hint hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                        aria-label="Delete habit"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
                </>
              )}
            </div>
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
                  <Plus className="w-3.5 h-3.5" />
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
                  <div className="w-20 h-20 rounded-3xl bg-tg-surface border border-tg-border/40 flex items-center justify-center shadow-sm overflow-hidden">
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
                    className="px-5 py-2.5 rounded-full bg-tg-blue text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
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
                            <Target className="w-3.5 h-3.5 text-tg-blue shrink-0" />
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
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSavingGoal(g.id)}
                            className="w-7 h-7 rounded-full flex items-center justify-center text-tg-text-hint hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            aria-label="Delete goal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
              <ChevronLeft className="w-5 h-5" />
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
