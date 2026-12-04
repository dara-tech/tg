'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart2, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { useDialogsStore } from '@/store/dialogs.store';
import { useMessagesStore } from '@/store/messages.store';

export default function ChatAnalyticsScreen() {
  const router = useRouter();
  const dialogs = useDialogsStore((s) => s.dialogs);
  const messagesByChat = useMessagesStore((s) => s.messagesByChat);

  const stats = useMemo(() => {
    let privateCount = 0;
    let groupCount = 0;
    let channelCount = 0;
    let unreadTotal = 0;
    let activeToday = 0;
    const todayKey = new Date().toISOString().slice(0, 10);

    const dayMap = new Map<string, { label: string; count: number }>();
    const now = Date.now();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now - i * 86400000);
      dayMap.set(d.toISOString().slice(0, 10), {
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        count: 0,
      });
    }

    for (const d of dialogs || []) {
      unreadTotal += d.unreadCount || 0;
      if (d.type === 'channel' || (d as any).isChannel) channelCount++;
      else if (d.type === 'group' || d.type === 'supergroup' || (d as any).isGroup) groupCount++;
      else privateCount++;

      const ts = (d as any).lastMessageDate || (d as any).date;
      if (ts && Number.isFinite(ts)) {
        const dt = new Date(ts > 1e12 ? ts : ts * 1000);
        if (!Number.isNaN(dt.getTime())) {
          const key = dt.toISOString().slice(0, 10);
          if (key === todayKey) activeToday++;
          const bucket = dayMap.get(key);
          if (bucket) bucket.count++;
        }
      }
    }

    let totalMsgs = 0;
    const chatCounts: { id: string; title: string; count: number }[] = [];
    for (const [chatId, msgs] of Object.entries(messagesByChat || {})) {
      if (!Array.isArray(msgs) || msgs.length === 0) continue;
      const dialog = (dialogs || []).find((d) => String(d.id) === String(chatId));
      chatCounts.push({
        id: chatId,
        title: dialog?.title || `Chat ${chatId}`,
        count: msgs.length,
      });
      totalMsgs += msgs.length;
    }
    chatCounts.sort((a, b) => b.count - a.count);

    const topUnread = [...(dialogs || [])]
      .filter((d) => (d.unreadCount || 0) > 0)
      .sort((a, b) => (b.unreadCount || 0) - (a.unreadCount || 0))
      .slice(0, 6)
      .map((d) => ({
        id: String(d.id),
        title: d.title || 'Chat',
        count: d.unreadCount || 0,
      }));

    const days = Array.from(dayMap.values());
    const maxDay = Math.max(1, ...days.map((d) => d.count));

    return {
      totalChats: (dialogs || []).length,
      privateCount,
      groupCount,
      channelCount,
      unreadTotal,
      activeToday,
      totalMsgs,
      days,
      maxDay,
      topChats: chatCounts.length > 0 ? chatCounts.slice(0, 6) : topUnread,
      usingUnreadFallback: chatCounts.length === 0,
    };
  }, [dialogs, messagesByChat]);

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

  // Donut Ring for Chat Mix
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
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 flex items-center justify-center shrink-0">
                <img
                  src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Speech%20balloon/3D/speech_balloon_3d.png"
                  alt="Unread"
                  className="w-6 h-6 object-contain"
                />
              </div>
              <div>
                <div className="text-sm font-bold text-tg-text tabular-nums">{stats.unreadTotal}</div>
                <div className="text-[10px] text-tg-text-hint">Unread</div>
              </div>
            </div>
            <div className="rounded-2xl bg-tg-bg/70 border border-tg-border/10 p-3 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-tg-blue/10 flex items-center justify-center shrink-0">
                <img
                  src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Bar%20chart/3D/bar_chart_3d.png"
                  alt="Tracked"
                  className="w-6 h-6 object-contain"
                />
              </div>
              <div>
                <div className="text-sm font-bold text-tg-text tabular-nums">
                  {stats.totalMsgs || stats.totalChats}
                </div>
                <div className="text-[10px] text-tg-text-hint">
                  {stats.totalMsgs ? 'Cached Msgs' : 'Tracked'}
                </div>
              </div>
            </div>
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
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r="3.5" className="fill-tg-bg stroke-tg-blue" strokeWidth="2" />
              </g>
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

        {/* Top Unread / Active Chats */}
        {stats.topChats.length > 0 && (
          <div className="rounded-3xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-2.5">
            <h3 className="text-xs font-bold text-tg-text flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-tg-blue" />
              {stats.usingUnreadFallback ? 'Top Unread Chats' : 'Top Active Chats'}
            </h3>
            <div className="divide-y divide-tg-border/10">
              {stats.topChats.map((c) => (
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
                    <span className="text-xs font-semibold text-tg-text truncate">{c.title}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[10px] font-mono font-semibold">
                      {c.count} {stats.usingUnreadFallback ? 'unread' : 'msgs'}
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
