'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  BellOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Pin,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useDialogsStore } from '@/store/dialogs.store';

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function ChatAnalyticsScreen() {
  const router = useRouter();
  const dialogs = useDialogsStore((s) => s.dialogs);

  const stats = useMemo(() => {
    const list = dialogs || [];
    let privateCount = 0;
    let groupCount = 0;
    let channelCount = 0;
    let unreadTotal = 0;
    let unreadChats = 0;
    let pinnedCount = 0;
    let mutedCount = 0;
    let activeToday = 0;

    const now = new Date();
    const todayKey = toLocalDateKey(now);

    const dayMap = new Map<string, { label: string; count: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      dayMap.set(toLocalDateKey(d), {
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        count: 0,
      });
    }

    const timeSlots = [
      { label: 'Morning', range: '6am–12pm', count: 0 },
      { label: 'Afternoon', range: '12pm–6pm', count: 0 },
      { label: 'Evening', range: '6pm–12am', count: 0 },
      { label: 'Night', range: '12am–6am', count: 0 },
    ];

    for (const d of list as any[]) {
      const unread = d.unreadCount || 0;
      unreadTotal += unread;
      if (unread > 0) unreadChats++;
      if (d.pinned || d.isPinned) pinnedCount++;
      if (d.muted || d.isMuted) mutedCount++;

      if (d.type === 'channel' || d.peerType === 'channel' || d.isChannel || d.broadcast) {
        channelCount++;
      } else if (
        d.type === 'group' ||
        d.type === 'supergroup' ||
        d.peerType === 'chat' ||
        d.isGroup ||
        d.megagroup
      ) {
        groupCount++;
      } else {
        privateCount++;
      }

      const ts = d.lastMessageDate || d.date;
      if (ts && Number.isFinite(ts)) {
        const dt = new Date(ts > 1e12 ? ts : ts * 1000);
        if (!Number.isNaN(dt.getTime())) {
          const key = toLocalDateKey(dt);
          if (key === todayKey) activeToday++;
          const bucket = dayMap.get(key);
          if (bucket) bucket.count++;

          const h = dt.getHours();
          if (h >= 6 && h < 12) timeSlots[0].count++;
          else if (h >= 12 && h < 18) timeSlots[1].count++;
          else if (h >= 18) timeSlots[2].count++;
          else timeSlots[3].count++;
        }
      }
    }

    const topUnread = [...(list as any[])]
      .filter((d) => (d.unreadCount || 0) > 0)
      .sort((a, b) => (b.unreadCount || 0) - (a.unreadCount || 0))
      .slice(0, 6)
      .map((d) => ({
        id: String(d.id),
        title: d.title || 'Chat',
        count: d.unreadCount || 0,
        lastMessage: d.lastMessage || '',
      }));

    const days = Array.from(dayMap.values());
    const maxDay = Math.max(1, ...days.map((d) => d.count));
    const maxSlot = Math.max(1, ...timeSlots.map((s) => s.count));
    const readRate = list.length ? Math.round(((list.length - unreadChats) / list.length) * 100) : 100;

    return {
      totalChats: list.length,
      privateCount,
      groupCount,
      channelCount,
      unreadTotal,
      unreadChats,
      pinnedCount,
      mutedCount,
      activeToday,
      readRate,
      days,
      maxDay,
      timeSlots,
      maxSlot,
      topUnread,
    };
  }, [dialogs]);

  // SVG Sparkline points
  const chartW = 300;
  const chartH = 90;
  const points = stats.days.map((d, i) => {
    const x = (i / Math.max(1, stats.days.length - 1)) * (chartW - 24) + 12;
    const y = chartH - 14 - (d.count / stats.maxDay) * (chartH - 28);
    return { x, y, count: d.count, label: d.label };
  });
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${chartH} L ${points[0].x} ${chartH} Z`;

  const totalMix = Math.max(1, stats.totalChats);
  const privPct = Math.round((stats.privateCount / totalMix) * 100);
  const grpPct = Math.round((stats.groupCount / totalMix) * 100);
  const chPct = Math.max(0, 100 - privPct - grpPct);

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative h-[52px] px-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/20 flex items-center justify-center hover:bg-tg-bg-secondary shrink-0"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="absolute left-1/2 -translate-x-1/2 text-[15px] font-semibold text-tg-text pointer-events-none">
            Chat Analytics
          </span>
          <div className="w-9 h-9 shrink-0" />
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-4">
        {/* Hero KPI Card */}
        <div className="rounded-3xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-tg-text-hint uppercase tracking-wider">
                Overview
              </span>
              <div className="text-2xl font-bold text-tg-text tracking-tight mt-0.5">
                {stats.totalChats} <span className="text-sm font-medium text-tg-text-secondary">Chats</span>
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-500 text-xs font-semibold flex items-center gap-1.5">
              <img
                src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png"
                alt="Active"
                className="w-4 h-4 object-contain"
              />
              {stats.activeToday} active today
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-tg-bg/70 border border-tg-border/10 p-3 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-tg-text tabular-nums">{stats.unreadTotal}</div>
                <div className="text-[10px] text-tg-text-hint">{stats.unreadChats} unread chats</div>
              </div>
            </div>
            <div className="rounded-2xl bg-tg-bg/70 border border-tg-border/10 p-3 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-tg-text tabular-nums">{stats.readRate}%</div>
                <div className="text-[10px] text-tg-text-hint">Inbox caught up</div>
              </div>
            </div>
          </div>

          {/* Quick Badges: Pinned & Muted */}
          <div className="flex items-center gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tg-bg/80 border border-tg-border/15 text-[11px] font-medium text-tg-text-secondary">
              <Pin className="w-3 h-3 text-tg-blue" /> {stats.pinnedCount} Pinned
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tg-bg/80 border border-tg-border/15 text-[11px] font-medium text-tg-text-secondary">
              <BellOff className="w-3 h-3 text-tg-text-hint" /> {stats.mutedCount} Muted
            </span>
          </div>
        </div>

        {/* 7-Day Activity Area Chart */}
        <div className="rounded-3xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-tg-text">7-Day Activity</h3>
            <span className="text-[10px] font-medium text-tg-text-hint">Chats active / day</span>
          </div>
          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-24 overflow-visible">
            <defs>
              <linearGradient id="chatAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill="url(#chatAreaGrad)" className="text-tg-blue" />
            <path
              d={linePath}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-tg-blue"
            />
            {points.map((p, idx) => (
              <circle
                key={idx}
                cx={p.x}
                cy={p.y}
                r="3.5"
                className="fill-tg-bg stroke-tg-blue"
                strokeWidth="2"
              />
            ))}
          </svg>
          <div className="grid grid-cols-7 text-center">
            {points.map((p, idx) => (
              <div key={idx} className="flex flex-col items-center">
                <span className="text-[10px] font-semibold text-tg-text-secondary">{p.label}</span>
                <span className="text-[9px] font-mono text-tg-text-hint">{p.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Time of Day Breakdown */}
        <div className="rounded-3xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-tg-text flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-tg-blue" /> Active Time of Day
          </h3>
          <div className="grid grid-cols-4 gap-2">
            {stats.timeSlots.map((slot) => {
              const pct = Math.round((slot.count / stats.maxSlot) * 100);
              return (
                <div
                  key={slot.label}
                  className="rounded-2xl bg-tg-bg/70 border border-tg-border/10 p-2.5 flex flex-col items-center text-center gap-1"
                >
                  <span className="text-sm font-bold text-tg-text tabular-nums">{slot.count}</span>
                  <div className="w-full h-1.5 rounded-full bg-tg-bg-secondary overflow-hidden">
                    <div className="h-full bg-tg-blue rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-[10px] font-semibold text-tg-text-secondary">{slot.label}</span>
                  <span className="text-[8px] text-tg-text-hint">{slot.range}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chat Mix */}
        <div className="rounded-3xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-tg-text">Chat Mix</h3>
          <div className="h-2.5 w-full rounded-full bg-tg-bg-secondary overflow-hidden flex">
            <div className="h-full bg-tg-blue" style={{ width: `${privPct}%` }} />
            <div className="h-full bg-emerald-500" style={{ width: `${grpPct}%` }} />
            <div className="h-full bg-violet-500" style={{ width: `${chPct}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center pt-1">
            <div>
              <div className="text-xs font-bold text-tg-text">{stats.privateCount}</div>
              <div className="text-[10px] text-tg-text-hint flex items-center justify-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-tg-blue" /> Private ({privPct}%)
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-tg-text">{stats.groupCount}</div>
              <div className="text-[10px] text-tg-text-hint flex items-center justify-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Groups ({grpPct}%)
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-tg-text">{stats.channelCount}</div>
              <div className="text-[10px] text-tg-text-hint flex items-center justify-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-500" /> Channels ({chPct}%)
              </div>
            </div>
          </div>
        </div>

        {/* Top Unread Chats */}
        {stats.topUnread.length > 0 && (
          <div className="rounded-3xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-2.5">
            <h3 className="text-xs font-bold text-tg-text flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-tg-blue" /> Top Unread Chats
            </h3>
            <div className="divide-y divide-tg-border/10">
              {stats.topUnread.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => router.push(`/dialogs/${c.id}`)}
                  className="w-full flex items-center justify-between py-2.5 px-1 hover:bg-tg-bg-secondary/40 rounded-xl text-left transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-tg-blue/10 text-tg-blue text-xs font-bold flex items-center justify-center shrink-0">
                      {c.title.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-tg-text truncate">{c.title}</div>
                      {c.lastMessage && (
                        <div className="text-[10px] text-tg-text-hint truncate">{c.lastMessage}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[10px] font-mono font-semibold">
                      {c.count} unread
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-tg-text-hint" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
