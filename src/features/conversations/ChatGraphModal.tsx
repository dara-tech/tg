'use client';

import React, { useMemo } from 'react';
import { BarChart2, FileText, Image as ImageIcon, MessageSquare, Mic, Video, X } from 'lucide-react';
import type { TelegramMessage } from '@/types/telegram';

interface ChatGraphModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  messages: TelegramMessage[];
}

export function ChatGraphModal({ open, onClose, title, messages }: ChatGraphModalProps) {
  const stats = useMemo(() => {
    let sent = 0;
    let received = 0;
    let photos = 0;
    let videos = 0;
    let voices = 0;
    let docs = 0;
    let textOnly = 0;
    const hourCounts = new Array(24).fill(0);
    const dayMap = new Map<string, { label: string; sent: number; received: number }>();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      dayMap.set(key, { label, sent: 0, received: 0 });
    }

    for (const msg of messages) {
      if (msg.isOut) sent++;
      else received++;

      const mediaType = msg.media?.type;
      if (mediaType === 'photo') photos++;
      else if (mediaType === 'video') videos++;
      else if (mediaType === 'voice' || mediaType === 'audio') voices++;
      else if (mediaType === 'document') docs++;
      else textOnly++;

      const date = new Date(msg.date * 1000);
      hourCounts[date.getHours()]++;
      const key = date.toISOString().slice(0, 10);
      const bucket = dayMap.get(key);
      if (bucket) {
        if (msg.isOut) bucket.sent++;
        else bucket.received++;
      }
    }

    let peakHour = 0;
    let peakCount = 0;
    hourCounts.forEach((c, h) => {
      if (c > peakCount) {
        peakCount = c;
        peakHour = h;
      }
    });

    const days = Array.from(dayMap.values());
    const maxDay = Math.max(1, ...days.map((d) => d.sent + d.received));

    return {
      total: messages.length,
      sent,
      received,
      photos,
      videos,
      voices,
      docs,
      textOnly,
      peakHour,
      days,
      maxDay,
    };
  }, [messages]);

  if (!open) return null;

  const mediaRows = [
    { label: 'Text', count: stats.textOnly, Icon: MessageSquare, color: 'bg-tg-blue' },
    { label: 'Photos', count: stats.photos, Icon: ImageIcon, color: 'bg-emerald-500' },
    { label: 'Videos', count: stats.videos, Icon: Video, color: 'bg-violet-500' },
    { label: 'Voice', count: stats.voices, Icon: Mic, color: 'bg-amber-500' },
    { label: 'Files', count: stats.docs, Icon: FileText, color: 'bg-rose-500' },
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-tg-bg text-tg-text flex flex-col">
      <header className="relative z-20 shrink-0 bg-transparent pt-[env(safe-area-inset-top)]">
        <div className="relative h-[52px] px-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/20 flex items-center justify-center hover:bg-tg-bg-secondary shrink-0"
            aria-label="Close Chat Graph"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="absolute left-1/2 -translate-x-1/2 text-[15px] font-semibold text-tg-text truncate max-w-[60%] pointer-events-none">
            Chat Graph
          </span>
          <div className="w-9 h-9 rounded-full bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
            <BarChart2 className="w-4 h-4" />
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-4">
        <p className="text-xs text-tg-text-secondary text-center truncate">{title}</p>

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 text-center shadow-sm">
            <div className="text-lg font-bold text-tg-text">{stats.total}</div>
            <div className="text-[10px] text-tg-text-hint">Loaded Msgs</div>
          </div>
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 text-center shadow-sm">
            <div className="text-lg font-bold text-tg-blue">
              {stats.total ? Math.round((stats.sent / stats.total) * 100) : 0}%
            </div>
            <div className="text-[10px] text-tg-text-hint">Sent by You</div>
          </div>
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 text-center shadow-sm">
            <div className="text-lg font-bold text-emerald-500">
              {String(stats.peakHour).padStart(2, '0')}:00
            </div>
            <div className="text-[10px] text-tg-text-hint">Peak Hour</div>
          </div>
        </div>

        {/* 7-Day Activity Bar Chart */}
        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-tg-text">7-Day Activity</h3>
            <div className="flex items-center gap-3 text-[10px] text-tg-text-secondary">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-tg-blue" /> Sent
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Received
              </span>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-32 pt-2">
            {stats.days.map((d, idx) => {
              const total = d.sent + d.received;
              const heightPct = Math.max(8, Math.round((total / stats.maxDay) * 100));
              const sentPct = total ? Math.round((d.sent / total) * 100) : 0;
              return (
                <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[9px] font-mono text-tg-text-hint">{total || ''}</span>
                  <div
                    className="w-full max-w-[24px] rounded-lg overflow-hidden bg-emerald-500/80 flex flex-col justify-end transition-all"
                    style={{ height: `${heightPct}%` }}
                  >
                    <div className="w-full bg-tg-blue" style={{ height: `${sentPct}%` }} />
                  </div>
                  <span className="text-[10px] text-tg-text-secondary font-medium">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Media & File Breakdown */}
        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
          <h3 className="text-xs font-bold text-tg-text">Content Breakdown</h3>
          <div className="space-y-2.5">
            {mediaRows.map(({ label, count, Icon, color }) => {
              const pct = stats.total ? Math.round((count / stats.total) * 100) : 0;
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
      </div>
    </div>
  );
}
