'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart2, ChevronLeft, FileText, Image as ImageIcon, MessageSquare, Mic, Users, Video } from 'lucide-react';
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

    for (const d of dialogs || []) {
      unreadTotal += d.unreadCount || 0;
      if (d.type === 'channel') channelCount++;
      else if (d.type === 'group' || d.type === 'supergroup') groupCount++;
      else privateCount++;
    }

    let totalMsgs = 0;
    let sent = 0;
    let photos = 0;
    let videos = 0;
    let voices = 0;
    let docs = 0;
    let textOnly = 0;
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
          const bucket = dayMap.get(dt.toISOString().slice(0, 10));
          if (bucket) bucket.count++;
        }
      }
    }

    const topUnread = [...(dialogs || [])]
      .filter((d) => (d.unreadCount || 0) > 0)
      .sort((a, b) => (b.unreadCount || 0) - (a.unreadCount || 0))
      .slice(0, 6)
      .map((d) => ({
        id: String(d.id),
        title: d.title || 'Chat',
        count: d.unreadCount || 0,
      }));

    const chatCounts: { id: string; title: string; count: number }[] = [];

    for (const [chatId, msgs] of Object.entries(messagesByChat || {})) {
      if (!Array.isArray(msgs) || msgs.length === 0) continue;
      const dialog = dialogs.find((d) => String(d.id) === String(chatId));
      chatCounts.push({
        id: chatId,
        title: dialog?.title || `Chat ${chatId}`,
        count: msgs.length,
      });

      for (const m of msgs) {
        totalMsgs++;
        if (m.isOut) sent++;
        const mt = m.media?.type;
        if (mt === 'photo') photos++;
        else if (mt === 'video') videos++;
        else if (mt === 'voice' || mt === 'audio') voices++;
        else if (mt === 'document') docs++;
        else textOnly++;

        if (m.date && Number.isFinite(m.date)) {
          const dt = new Date(m.date * 1000);
          if (!Number.isNaN(dt.getTime())) {
            const key = dt.toISOString().slice(0, 10);
            const bucket = dayMap.get(key);
            if (bucket) bucket.count++;
          }
        }
      }
    }

    chatCounts.sort((a, b) => b.count - a.count);
    const days = Array.from(dayMap.values());
    const maxDay = Math.max(1, ...days.map((d) => d.count));

    return {
      totalChats: dialogs.length,
      privateCount,
      groupCount,
      channelCount,
      unreadTotal,
      totalMsgs,
      sent,
      photos,
      videos,
      voices,
      docs,
      textOnly,
      days,
      maxDay,
      topChats: chatCounts.length > 0 ? chatCounts.slice(0, 6) : topUnread,
      usingUnreadFallback: chatCounts.length === 0,
    };
  }, [dialogs, messagesByChat]);

  const mediaRows = [
    { label: 'Text', count: stats.textOnly, Icon: MessageSquare, color: 'bg-tg-blue' },
    { label: 'Photos', count: stats.photos, Icon: ImageIcon, color: 'bg-emerald-500' },
    { label: 'Videos', count: stats.videos, Icon: Video, color: 'bg-violet-500' },
    { label: 'Voice', count: stats.voices, Icon: Mic, color: 'bg-amber-500' },
    { label: 'Files', count: stats.docs, Icon: FileText, color: 'bg-rose-500' },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative h-[52px] px-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-tg-surface shrink-0"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="absolute left-1/2 -translate-x-1/2 text-[15px] font-semibold text-tg-text pointer-events-none">
            Chat Analytics
          </span>
          <div className="w-9 h-9 rounded-full bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
            <BarChart2 className="w-4 h-4" />
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-4">
        {/* Top Summary */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 text-center shadow-sm">
            <div className="text-lg font-bold text-tg-text">{stats.totalChats}</div>
            <div className="text-[10px] text-tg-text-hint">Total Chats</div>
          </div>
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 text-center shadow-sm">
            <div className="text-lg font-bold text-tg-blue">{stats.totalMsgs}</div>
            <div className="text-[10px] text-tg-text-hint">Cached Msgs</div>
          </div>
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 text-center shadow-sm">
            <div className="text-lg font-bold text-rose-500">{stats.unreadTotal}</div>
            <div className="text-[10px] text-tg-text-hint">Unread</div>
          </div>
        </div>

        {/* Chat Types */}
        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm flex items-center justify-around text-center">
          <div>
            <div className="text-sm font-bold text-tg-text">{stats.privateCount}</div>
            <div className="text-[10px] text-tg-text-hint">Private</div>
          </div>
          <div className="h-6 w-px bg-tg-border/20" />
          <div>
            <div className="text-sm font-bold text-tg-text">{stats.groupCount}</div>
            <div className="text-[10px] text-tg-text-hint">Groups</div>
          </div>
          <div className="h-6 w-px bg-tg-border/20" />
          <div>
            <div className="text-sm font-bold text-tg-text">{stats.channelCount}</div>
            <div className="text-[10px] text-tg-text-hint">Channels</div>
          </div>
        </div>

        {/* 7-Day Activity */}
        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-tg-text">7-Day Message Activity</h3>
          <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
            {stats.days.map((d, idx) => {
              const heightPct = Math.max(8, Math.round((d.count / stats.maxDay) * 100));
              return (
                <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[9px] font-mono text-tg-text-hint">{d.count || ''}</span>
                  <div
                    className="w-full max-w-[24px] rounded-lg bg-tg-blue transition-all"
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[10px] text-tg-text-secondary font-medium">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Active Chats */}
        {stats.topChats.length > 0 && (
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-2.5">
            <h3 className="text-xs font-bold text-tg-text flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-tg-blue" />{' '}
              {stats.usingUnreadFallback ? 'Top Unread Chats' : 'Top Active Chats'}
            </h3>
            <div className="space-y-2">
              {stats.topChats.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => router.push(`/dialogs/${c.id}`)}
                  className="w-full flex items-center justify-between py-1.5 px-2 rounded-xl hover:bg-tg-bg-secondary/60 text-left"
                >
                  <span className="text-xs font-medium text-tg-text truncate">
                    {idx + 1}. {c.title}
                  </span>
                  <span className="text-[11px] font-mono text-tg-blue shrink-0">
                    {c.count} {stats.usingUnreadFallback ? 'unread' : 'msgs'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Content Breakdown */}
        {stats.totalMsgs > 0 && (
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-tg-text">Content Breakdown</h3>
          <div className="space-y-2.5">
            {mediaRows.map(({ label, count, Icon, color }) => {
              const pct = stats.totalMsgs ? Math.round((count / stats.totalMsgs) * 100) : 0;
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5 font-medium text-tg-text">
                      <Icon className="w-3.5 h-3.5 text-tg-text-secondary" />
                      {label}
                    </span>
                    <span className="font-mono text-tg-text-secondary">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-tg-bg-secondary overflow-hidden">
                    <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        )}
      </main>
    </div>
  );
}
