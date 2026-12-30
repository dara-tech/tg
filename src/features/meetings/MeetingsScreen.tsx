'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import clsx from 'clsx';
import { CalendarClock, ChevronRight, Check, Clock, X } from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import {
  listChatMeetings,
  meetingDayLabel,
  meetingDurationLabel,
  meetingEndTime,
  meetingRemindLabel,
  meetingStartDate,
  readChatMeetings,
  removeChatMeeting,
  saveChatMeeting,
  syncMeetingReminders,
  type ChatMeeting,
} from '@/features/chat-list/chatMeetings';

function sortByStart(list: ChatMeeting[]): ChatMeeting[] {
  return [...list].sort(
    (a, b) => (meetingStartDate(a)?.getTime() ?? 0) - (meetingStartDate(b)?.getTime() ?? 0)
  );
}

function MeetingCard({
  meeting,
  past = false,
  onOpen,
  onRemove,
}: {
  meeting: ChatMeeting;
  past?: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const start = meetingStartDate(meeting);
  const meta = [
    meeting.note,
    meetingDurationLabel(meeting.durationMin),
    meeting.remindMin > 0 ? meetingRemindLabel(meeting.remindMin) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="flex items-stretch rounded-[22px] xl:rounded-2xl bg-tg-surface/60 border border-tg-border/40 overflow-hidden">
      <button
        type="button"
        onClick={onOpen}
        className="flex-1 min-w-0 flex items-center gap-3 pl-3 pr-2 py-3 text-left active:opacity-80 transition-opacity"
      >
        <span
          className={clsx(
            'w-[46px] h-[46px] xl:w-[54px] xl:h-[54px] xl:rounded-[14px] rounded-[16px] shrink-0 flex flex-col items-center justify-center border',
            past
              ? 'bg-tg-surface border-tg-border/40 text-tg-text-secondary'
              : 'bg-tg-blue/15 border-tg-blue/30 text-tg-blue'
          )}
        >
          <span className="text-[9px] font-bold uppercase tracking-wide leading-none">
            {start ? format(start, 'EEE') : '—'}
          </span>
          <span className="text-[16px] font-bold tabular-nums leading-tight">
            {start ? format(start, 'd') : ''}
          </span>
        </span>
        <span className="flex-1 min-w-0 block">
          <span
            className={clsx(
              'block text-[13.5px] font-bold truncate tabular-nums',
              past ? 'text-tg-text-secondary' : 'text-tg-text'
            )}
          >
            {meeting.time} – {meetingEndTime(meeting)}
          </span>
          <span className="block text-[12px] font-semibold text-tg-text-secondary truncate mt-0.5">
            {meetingDayLabel(meeting.date)} · {meeting.chatTitle}
          </span>
          {meta && <span className="block text-[11px] text-tg-text-hint truncate mt-0.5">{meta}</span>}
        </span>
        <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove meeting"
        className="w-10 shrink-0 flex items-center justify-center border-l border-tg-border/40 text-tg-text-hint active:bg-rose-500/15 active:text-rose-400 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export default function MeetingsScreen() {
  const router = useRouter();
  const [meetings, setMeetings] = useState<ChatMeeting[]>(() =>
    typeof window === 'undefined' ? [] : listChatMeetings()
  );

  useEffect(() => {
    const reload = () => setMeetings(listChatMeetings());
    reload();
    window.addEventListener('tg-calendar-sync', reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener('tg-calendar-sync', reload);
      window.removeEventListener('storage', reload);
    };
  }, []);

  const now = Date.now();
  const upcoming: ChatMeeting[] = [];
  const past: ChatMeeting[] = [];
  for (const m of meetings) {
    const start = meetingStartDate(m)?.getTime() ?? 0;
    const end = start + (m.durationMin || 30) * 60000;
    (end >= now ? upcoming : past).push(m);
  }
  past.reverse();

  const handleRemove = (meeting: ChatMeeting) => {
    setMeetings((cur) => cur.filter((x) => x.chatId !== meeting.chatId));
    toast('Meeting removed', 'info', {
      actionLabel: 'Undo',
      durationMs: 3600,
      onAction: () => {
        setMeetings((cur) => (cur.some((x) => x.chatId === meeting.chatId) ? cur : sortByStart([...cur, meeting])));
        void saveChatMeeting(meeting).then(() => void syncMeetingReminders(readChatMeetings()));
      },
    });
    void removeChatMeeting(meeting.chatId).then(() => void syncMeetingReminders(readChatMeetings()));
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide select-none">
      <header className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 sticky top-0 bg-tg-bg/95 backdrop-blur-xl z-20 xl:hidden">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-tg-text text-[19px] font-bold tracking-tight leading-tight">Meetings</h1>
              {upcoming.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-tg-blue/15 text-tg-blue whitespace-nowrap">
                  {upcoming.length} upcoming
                </span>
              )}
            </div>
            <p className="text-[11px] text-tg-text-hint font-medium mt-0.5">
              Chats you scheduled a date & time for
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-tg-blue/15 border border-tg-blue/30 flex items-center justify-center text-tg-blue shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
        </div>
      </header>

      <div className="hidden xl:flex shrink-0 items-center justify-between gap-4 px-7 pb-4 pt-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] font-extrabold tracking-[-0.02em] leading-tight text-tg-text">Meetings</h1>
            {upcoming.length > 0 && (
              <span className="rounded-full bg-tg-blue/15 px-2 py-0.5 text-[10.5px] font-bold text-tg-blue whitespace-nowrap">
                {upcoming.length} upcoming
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[12.5px] font-medium text-tg-text-secondary">
            Chats you scheduled a date &amp; time for
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => router.push('/calendar')}
            className="inline-flex h-9 items-center gap-1.5 rounded-[11px] bg-tg-bg-secondary px-3.5 text-[13px] font-semibold text-tg-text-secondary ring-1 ring-inset ring-tg-border/60 transition-colors hover:bg-tg-surface hover:text-tg-text"
          >
            <CalendarClock className="h-4 w-4" />
            Open Calendar
          </button>
          <button
            type="button"
            onClick={() => router.push('/dialogs')}
            className="inline-flex h-9 items-center gap-1.5 rounded-[11px] bg-tg-blue px-3.5 text-[13px] font-bold text-white transition-transform active:scale-95"
          >
            Go to Chats
          </button>
        </div>
      </div>

      <div className="px-4 pt-3 pb-24 md:pb-6 xl:px-7 xl:pb-7 xl:pt-1">
        {meetings.length > 0 && (
          <div className="mb-5 hidden gap-2.5 xl:flex">
            <div className="flex flex-1 items-center gap-3 rounded-[18px] border border-tg-border/40 bg-tg-surface/60 px-4 py-3.5">
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[11px] bg-tg-blue/15 text-tg-blue">
                <CalendarClock className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <b className="block text-[19px] font-extrabold leading-none tracking-[-0.01em] tabular-nums text-tg-text">
                  {upcoming.length}
                </b>
                <span className="mt-1 block text-[11.5px] text-tg-text-secondary">Upcoming meetings</span>
              </div>
            </div>
            <div className="flex flex-1 items-center gap-3 rounded-[18px] border border-tg-border/40 bg-tg-surface/60 px-4 py-3.5">
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[11px] bg-emerald-500/15 text-emerald-400">
                <Clock className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                {(() => {
                  const next = sortByStart(upcoming)[0];
                  const start = next ? meetingStartDate(next) : null;
                  if (!next || !start) {
                    return (
                      <>
                        <b className="block text-[19px] font-extrabold leading-tight tracking-[-0.01em] text-tg-text">
                          None
                        </b>
                        <span className="mt-0.5 block truncate text-[11.5px] text-tg-text-secondary">
                          No upcoming meeting scheduled
                        </span>
                      </>
                    );
                  }
                  const nowD = new Date(now);
                  const dayDiff = Math.round(
                    (new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() -
                      new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate()).getTime()) /
                      86400000
                  );
                  const when =
                    dayDiff === 0
                      ? `Today ${format(start, 'HH:mm')}`
                      : dayDiff === 1
                        ? `Tomorrow ${format(start, 'HH:mm')}`
                        : format(start, 'EEE d MMM, HH:mm');
                  return (
                    <>
                      <b className="block truncate text-[19px] font-extrabold leading-tight tracking-[-0.01em] tabular-nums text-tg-text">
                        {when}
                      </b>
                      <span className="mt-0.5 block truncate text-[11.5px] text-tg-text-secondary">
                        Next — {next.chatTitle}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>
            <div className="flex flex-1 items-center gap-3 rounded-[18px] border border-tg-border/40 bg-tg-surface/60 px-4 py-3.5">
              <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[11px] bg-slate-400/15 text-slate-400">
                <Check className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <b className="block text-[19px] font-extrabold leading-none tracking-[-0.01em] tabular-nums text-tg-text">
                  {past.length}
                </b>
                <span className="mt-1 block text-[11.5px] text-tg-text-secondary">Past meetings</span>
              </div>
            </div>
          </div>
        )}

        {meetings.length === 0 ? (
          <div className="flex flex-col items-center text-center py-16 px-6">
            <div className="w-16 h-16 rounded-[24px] bg-tg-blue/10 border border-tg-blue/25 flex items-center justify-center text-tg-blue mb-4">
              <CalendarClock className="w-7 h-7" />
            </div>
            <p className="text-tg-text text-[15px] font-bold">No meetings scheduled</p>
            <p className="text-tg-text-secondary text-[12.5px] mt-1.5 max-w-[260px] leading-relaxed">
              Long-press a chat, tap <span className="text-tg-blue font-semibold">Schedule meeting</span>, and it
              will show up here.
            </p>
            <button
              type="button"
              onClick={() => router.push('/dialogs')}
              className="mt-4 h-10 px-5 rounded-full bg-tg-blue text-white text-[13px] font-bold active:scale-95 transition-transform"
            >
              Go to Chats
            </button>
          </div>
        ) : (
          <div className="xl:grid xl:grid-cols-2 xl:items-start xl:gap-6">
            {upcoming.length > 0 && (
              <section className="mb-5 xl:mb-0">
                <div className="flex items-center justify-between px-1 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-tg-text-hint">
                    Upcoming
                  </span>
                  <span className="text-[11px] font-semibold text-tg-text-hint tabular-nums">{upcoming.length}</span>
                </div>
                <div className="flex flex-col gap-2 xl:gap-2.5">
                  {upcoming.map((m) => (
                    <MeetingCard
                      key={m.chatId}
                      meeting={m}
                      onOpen={() => router.push(`/chat/${m.chatId}`)}
                      onRemove={() => handleRemove(m)}
                    />
                  ))}
                </div>
                <div className="mt-4 hidden gap-2.5 rounded-[13px] border border-dashed border-tg-blue/35 bg-tg-blue/[0.07] px-3.5 py-3 text-[12px] leading-[1.5] text-tg-text-secondary xl:flex">
                  <span>
                    Tip: schedule a meeting from any chat — open a chat and choose{' '}
                    <b className="font-bold text-tg-text">Schedule meeting</b>. It appears here and in Calendar
                    automatically.
                  </span>
                </div>
              </section>
            )}
            {past.length > 0 && (
              <section>
                <div className="flex items-center justify-between px-1 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-tg-text-hint">Past</span>
                  <span className="text-[11px] font-semibold text-tg-text-hint tabular-nums">{past.length}</span>
                </div>
                <div className="flex flex-col gap-2 xl:gap-2.5">
                  {past.map((m) => (
                    <MeetingCard
                      key={m.chatId}
                      meeting={m}
                      past
                      onOpen={() => router.push(`/chat/${m.chatId}`)}
                      onRemove={() => handleRemove(m)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
