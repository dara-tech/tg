'use client';

import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhIcon } from '@/components/icons/PhIcon';
import { useDialogsStore } from '@/store/dialogs.store';
import { toDateKey, useHabitSavingStore } from '@/store/habitSaving.store';

interface StoredMission {
  id: string;
  title: string;
  location: string;
  dateRange: string;
  status?: string;
  tasks?: Array<{ done: boolean }>;
}

export default function TodayScreen() {
  const navigate = useNavigate();

  const dialogs = useDialogsStore((s) => s.dialogs);
  const unreadCount = useMemo(
    () => dialogs.reduce((acc, d) => acc + (!d.isMuted && d.unreadCount > 0 ? d.unreadCount : 0), 0),
    [dialogs]
  );

  const habits = useHabitSavingStore((s) => s.habits);
  const toggleHabitDate = useHabitSavingStore((s) => s.toggleHabitDate);
  const todayKey = toDateKey(new Date());
  const doneTodayCount = useMemo(
    () => habits.filter((h) => h.completedDates.includes(todayKey)).length,
    [habits, todayKey]
  );

  const missions = useMemo<StoredMission[]>(() => {
    try {
      const raw = localStorage.getItem('tg_missions_v1');
      return raw ? (JSON.parse(raw) as StoredMission[]) : [];
    } catch {
      return [];
    }
  }, []);

  const activeMissions = useMemo(
    () => missions.filter((m) => m.status !== 'Approved').slice(0, 4),
    [missions]
  );

  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    []
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform md:hidden"
            aria-label="Back"
          >
            <PhIcon name="CaretLeft" size={20} />
          </button>
        </div>

        <h1 className="text-[17px] font-bold text-center truncate">Today</h1>

        <div className="flex items-center justify-end">
          <span className="px-2.5 py-1 rounded-full bg-tg-surface border border-tg-border/15 text-[11px] font-medium text-tg-text-secondary">
            {todayLabel}
          </span>
        </div>
      </div>

      <div className="p-4 space-y-4 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => navigate('/missions')}
            className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 text-left space-y-2 hover:border-tg-blue/40 transition-colors"
          >
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Missions</span>
              <PhIcon name="ShieldCheck" size={17} className="text-tg-blue" />
            </div>
            <p className="text-xl font-bold tracking-tight">{activeMissions.length}</p>
            <p className="text-[10px] text-tg-text-hint">Active field missions</p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/habits')}
            className="rounded-2xl bg-gradient-to-br from-tg-blue/15 to-tg-surface border border-tg-blue/35 p-3.5 text-left space-y-2 hover:border-tg-blue/60 transition-colors"
          >
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Habits</span>
              <PhIcon name="ListChecks" size={17} className="text-tg-blue" />
            </div>
            <p className="text-xl font-bold tracking-tight">
              {doneTodayCount}
              <span className="text-sm font-semibold text-tg-text-secondary"> / {habits.length}</span>
            </p>
            <p className="text-[10px] text-tg-text-hint">
              {habits.length ? 'Done today · tap to open' : 'Add your first habit'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/dialogs')}
            className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 text-left space-y-2 hover:border-tg-blue/40 transition-colors"
          >
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Unread Chats</span>
              <PhIcon name="ChatCircle" size={17} className="text-emerald-500" />
            </div>
            <p className="text-xl font-bold tracking-tight">{unreadCount}</p>
            <p className="text-[10px] text-tg-text-hint">Telegram messages</p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/spending')}
            className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 text-left space-y-2 hover:border-tg-blue/40 transition-colors"
          >
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Spending</span>
              <PhIcon name="Wallet" size={17} className="text-violet-500" />
            </div>
            <p className="text-sm font-bold tracking-tight pt-1">View Ledger</p>
            <p className="text-[10px] text-tg-text-hint">Monthly expenses</p>
          </button>
        </div>

        {habits.length > 0 && (
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
                Today&apos;s habits
              </h2>
              <button
                type="button"
                onClick={() => navigate('/habits')}
                className="text-[11px] font-semibold text-tg-blue flex items-center gap-0.5"
              >
                <span>Open</span>
                <PhIcon name="ArrowUpRight" size={13} />
              </button>
            </div>
            <div className="space-y-2">
              {habits.slice(0, 4).map((h) => {
                const done = h.completedDates.includes(todayKey);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHabitDate(h.id, todayKey)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-colors ${
                      done
                        ? 'bg-tg-blue/10 border-tg-blue/35'
                        : 'bg-tg-bg-secondary border-tg-border/15 hover:border-tg-border/40'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        done ? 'bg-tg-blue border-tg-blue text-white' : 'border-tg-text-hint/50 text-transparent'
                      }`}
                    >
                      <PhIcon name="Check" size={11} />
                    </span>
                    <span
                      className={`text-[13px] font-medium truncate ${
                        done ? 'line-through text-tg-text-secondary' : 'text-tg-text'
                      }`}
                    >
                      {h.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
              Active Missions
            </h2>
            <button
              type="button"
              onClick={() => navigate('/missions')}
              className="text-[11px] font-semibold text-tg-blue flex items-center gap-0.5"
            >
              <span>Open</span>
              <PhIcon name="ArrowUpRight" size={13} />
            </button>
          </div>
          {activeMissions.length === 0 ? (
            <p className="text-xs text-tg-text-hint py-2">No active missions right now.</p>
          ) : (
            <div className="space-y-2">
              {activeMissions.map((m) => {
                const done = (m.tasks || []).filter((t) => t.done).length;
                const total = (m.tasks || []).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => navigate('/missions')}
                    className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-tg-bg/70 border border-tg-border/10 text-left hover:border-tg-blue/30"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{m.title}</p>
                      <p className="text-[11px] text-tg-text-secondary truncate">
                        {m.location} · {m.dateRange}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[10px] font-semibold shrink-0">
                      {m.status || 'Planned'} {total > 0 ? `· ${done}/${total}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => navigate('/ask-ai')}
              className="flex items-center gap-2 p-3 rounded-xl bg-tg-surface border border-tg-border/15 text-xs font-semibold hover:border-tg-blue/40"
            >
              <PhIcon name="ChatsCircle" size={17} className="text-tg-blue" />
              <span>Ask AI</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/notes')}
              className="flex items-center gap-2 p-3 rounded-xl bg-tg-surface border border-tg-border/15 text-xs font-semibold hover:border-tg-blue/40"
            >
              <PhIcon name="Notebook" size={17} className="text-amber-500" />
              <span>Notes</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/calendar')}
              className="flex items-center gap-2 p-3 rounded-xl bg-tg-surface border border-tg-border/15 text-xs font-semibold hover:border-tg-blue/40"
            >
              <PhIcon name="CalendarBlank" size={17} className="text-emerald-500" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="flex items-center gap-2 p-3 rounded-xl bg-tg-surface border border-tg-border/15 text-xs font-semibold hover:border-tg-blue/40"
            >
              <PhIcon name="Storefront" size={17} className="text-violet-500" />
              <span>Store</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
