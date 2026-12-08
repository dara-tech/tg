'use client';

import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Calendar,
  Flame,
  Wallet,
  MessageSquare,
  ClipboardCheck,
  ArrowUpRight,
  Sparkles,
  StickyNote,
  Store,
} from 'lucide-react';
import { useDialogsStore } from '@/store/dialogs.store';
import { useHabitSavingStore, getHabitStreak } from '@/store/habitSaving.store';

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
  const topStreak = useMemo(() => {
    if (!habits.length) return 0;
    return Math.max(...habits.map((h) => getHabitStreak(h.checkins || [])));
  }, [habits]);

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
            <ChevronLeft className="w-5 h-5" />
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
              <ClipboardCheck className="w-4 h-4 text-tg-blue" />
            </div>
            <p className="text-xl font-bold tracking-tight">{activeMissions.length}</p>
            <p className="text-[10px] text-tg-text-hint">Active field missions</p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/habits')}
            className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 text-left space-y-2 hover:border-tg-blue/40 transition-colors"
          >
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Habit Streak</span>
              <Flame className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-xl font-bold tracking-tight">{topStreak}d</p>
            <p className="text-[10px] text-tg-text-hint">{habits.length} tracked habits</p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/dialogs')}
            className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 text-left space-y-2 hover:border-tg-blue/40 transition-colors"
          >
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Unread Chats</span>
              <MessageSquare className="w-4 h-4 text-emerald-500" />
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
              <Wallet className="w-4 h-4 text-violet-500" />
            </div>
            <p className="text-sm font-bold tracking-tight pt-1">View Ledger</p>
            <p className="text-[10px] text-tg-text-hint">Monthly expenses</p>
          </button>
        </div>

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
              <ArrowUpRight className="w-3.5 h-3.5" />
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
              <Sparkles className="w-4 h-4 text-tg-blue" />
              <span>Ask AI</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/notes')}
              className="flex items-center gap-2 p-3 rounded-xl bg-tg-surface border border-tg-border/15 text-xs font-semibold hover:border-tg-blue/40"
            >
              <StickyNote className="w-4 h-4 text-amber-500" />
              <span>Notes</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/calendar')}
              className="flex items-center gap-2 p-3 rounded-xl bg-tg-surface border border-tg-border/15 text-xs font-semibold hover:border-tg-blue/40"
            >
              <Calendar className="w-4 h-4 text-emerald-500" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="flex items-center gap-2 p-3 rounded-xl bg-tg-surface border border-tg-border/15 text-xs font-semibold hover:border-tg-blue/40"
            >
              <Store className="w-4 h-4 text-violet-500" />
              <span>Store</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
