import { LocalNotifications } from '@capacitor/local-notifications';
import { format } from 'date-fns';
import type { CalendarEvent } from '@/features/calendar/CalendarScreen';
import { EVENTS_STAMP_KEY, mirrorCalendarEvents } from '@/features/calendar/calendarVault';

export interface ChatMeeting {
  chatId: string;
  chatTitle: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMin: number;
  remindMin: number; // 0 = no reminder
  note: string;
}

export interface MeetingDraft {
  date: string;
  time: string;
  durationMin: number;
  remindMin: number;
  note: string;
}

export type MeetingSaveOutcome = 'saved' | 'backup' | 'lost';

export interface MeetingDayOption {
  iso: string;
  label: string;
  dayNum: number;
}

export const MEETING_DURATIONS = [15, 30, 45, 60] as const;
export const MEETING_REMINDS = [0, 10, 30, 60] as const;

const CALENDAR_STORAGE_KEY = 'tg_calendar_events_v3';
const MEETING_ID_PREFIX = 'chat-meeting-';
// Reserved pending-notification ID range, clear of chat notifications (1000+) and habit reminders (1_000_000+).
const MEETING_NOTIF_ID_BASE = 2_000_000;

function pad2(n: number): string {
  return (n < 10 ? '0' : '') + n;
}

function minutesOf(time: string): number {
  const [h, m] = (time || '').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function meetingEndTime(m: Pick<ChatMeeting, 'time' | 'durationMin'>): string {
  const total = ((minutesOf(m.time) + (m.durationMin || 30)) % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function toDate(iso: string, time: string): Date | null {
  const day = parseIsoDate(iso);
  if (!day) return null;
  const mins = minutesOf(time);
  day.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  return day;
}

export function meetingDayLabel(date: string, now: Date = new Date()): string {
  const d = parseIsoDate(date);
  if (!d) return date;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return format(d, 'MMM d');
}

/** Hold-sheet meeting card heading: "Today · 14:30 – 15:00". */
export function meetingTitle(m: ChatMeeting): string {
  return `${meetingDayLabel(m.date)} · ${m.time} – ${meetingEndTime(m)}`;
}

/** Toast label: "Tomorrow, 10:15 – 11:00". */
export function meetingLongLabel(m: ChatMeeting): string {
  return `${meetingDayLabel(m.date)}, ${m.time} – ${meetingEndTime(m)}`;
}

/** Row chip label: "Today 14:30" / "Dec 31 09:00". */
export function meetingShortLabel(m: ChatMeeting): string {
  return `${meetingDayLabel(m.date)} ${m.time}`;
}

export function meetingRemindLabel(remindMin: number): string {
  if (!remindMin) return 'No reminder';
  return `Remind ${remindMin === 60 ? '1 h' : `${remindMin} min`} before`;
}

export function meetingDurationLabel(durationMin: number): string {
  return durationMin === 60 ? '1 h' : `${durationMin} min`;
}

export function meetingSummary(draft: Pick<MeetingDraft, 'date' | 'time' | 'durationMin'>): string {
  const end = meetingEndTime({ time: draft.time, durationMin: draft.durationMin });
  return `${meetingDayLabel(draft.date)} · ${draft.time} – ${end}  ·  ${meetingDurationLabel(draft.durationMin)}`;
}

export function meetingDayOptions(now: Date = new Date()): MeetingDayOption[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { iso: format(d, 'yyyy-MM-dd'), label: i === 0 ? 'Today' : format(d, 'EEE'), dayNum: d.getDate() };
  });
}

export function defaultMeetingDraft(now: Date = new Date()): MeetingDraft {
  const mins = now.getHours() * 60 + now.getMinutes();
  const next = Math.ceil((mins + 1) / 30) * 30;
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (next >= 20 * 60) {
    base.setDate(base.getDate() + 1);
    return { date: format(base, 'yyyy-MM-dd'), time: '09:00', durationMin: 30, remindMin: 10, note: '' };
  }
  const slot = next < 8 * 60 ? 9 * 60 : next;
  return {
    date: format(base, 'yyyy-MM-dd'),
    time: `${pad2(Math.floor(slot / 60))}:${pad2(slot % 60)}`,
    durationMin: 30,
    remindMin: 10,
    note: '',
  };
}

function readEvents(): CalendarEvent[] {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CalendarEvent[]) : [];
  } catch {
    return [];
  }
}

function eventToMeeting(e: CalendarEvent): ChatMeeting | null {
  if (typeof e.id !== 'string' || !e.id.startsWith(MEETING_ID_PREFIX) || !e.chatId) return null;
  if (!parseIsoDate(e.date) || !/^\d{2}:\d{2}$/.test(e.time || '')) return null;
  return {
    chatId: e.chatId,
    chatTitle: e.chatTitle || e.title || 'Chat',
    date: e.date,
    time: e.time,
    durationMin: e.durationMin && e.durationMin > 0 ? e.durationMin : 30,
    remindMin: typeof e.remindMin === 'number' ? e.remindMin : 10,
    note: e.note || '',
  };
}

function meetingToEvent(m: ChatMeeting): CalendarEvent {
  return {
    id: MEETING_ID_PREFIX + m.chatId,
    title: `Meeting · ${m.chatTitle}`,
    date: m.date,
    time: m.time,
    category: 'work',
    source: 'local',
    sourceMeta: { type: 'chat' },
    durationMin: m.durationMin,
    remindMin: m.remindMin,
    note: m.note || undefined,
    chatId: m.chatId,
    chatTitle: m.chatTitle,
  };
}

export function readChatMeetings(): Record<string, ChatMeeting> {
  const out: Record<string, ChatMeeting> = {};
  for (const e of readEvents()) {
    const m = eventToMeeting(e);
    if (m) out[m.chatId] = m;
  }
  return out;
}

export function meetingStartDate(m: Pick<ChatMeeting, 'date' | 'time'>): Date | null {
  return toDate(m.date, m.time);
}

/** All chat meetings sorted by start time (soonest first). */
export function listChatMeetings(): ChatMeeting[] {
  return Object.values(readChatMeetings()).sort(
    (a, b) => (meetingStartDate(a)?.getTime() ?? 0) - (meetingStartDate(b)?.getTime() ?? 0)
  );
}

/** Mirrors CalendarScreen's persist contract so the Calendar tab and the chat list stay in sync. */
async function persistMeetingEvents(next: CalendarEvent[]): Promise<MeetingSaveOutcome> {
  const serialized = JSON.stringify(next);
  const at = Date.now();
  let localOk = true;
  try {
    localStorage.setItem(CALENDAR_STORAGE_KEY, serialized);
    localOk = localStorage.getItem(CALENDAR_STORAGE_KEY) === serialized;
    if (localOk) {
      localStorage.setItem(EVENTS_STAMP_KEY, String(at));
      window.dispatchEvent(new CustomEvent('tg-calendar-sync'));
    }
  } catch {
    localOk = false;
  }
  const mirrored = await mirrorCalendarEvents(next, at).catch(() => false);
  if (mirrored && !localOk) {
    window.dispatchEvent(new CustomEvent('tg-calendar-vault-sync'));
  }
  return localOk ? 'saved' : mirrored ? 'backup' : 'lost';
}

export async function saveChatMeeting(meeting: ChatMeeting): Promise<MeetingSaveOutcome> {
  const events = readEvents();
  const evt = meetingToEvent(meeting);
  const idx = events.findIndex((e) => e.id === evt.id);
  const next = idx >= 0 ? events.map((e, i) => (i === idx ? evt : e)) : [...events, evt];
  return persistMeetingEvents(next);
}

export async function removeChatMeeting(chatId: string): Promise<MeetingSaveOutcome> {
  const events = readEvents();
  const next = events.filter((e) => e.id !== MEETING_ID_PREFIX + chatId);
  if (next.length === events.length) return 'saved';
  return persistMeetingEvents(next);
}

function meetingNotifId(chatId: string): number {
  let h = 0;
  for (let i = 0; i < chatId.length; i++) h = (h * 31 + chatId.charCodeAt(i)) % 500000;
  return MEETING_NOTIF_ID_BASE + h;
}

/**
 * Replaces the pending chat-meeting reminders with one per upcoming meeting.
 * Web builds only fire these while the page is open; native builds deliver them in the background.
 */
export async function syncMeetingReminders(meetings: Record<string, ChatMeeting>, now: Date = new Date()): Promise<void> {
  try {
    const pending = await LocalNotifications.getPending();
    const stale = pending.notifications
      .filter((n) => (n.extra as { chatMeeting?: boolean } | undefined)?.chatMeeting)
      .map((n) => ({ id: n.id }));
    if (stale.length > 0) {
      await LocalNotifications.cancel({ notifications: stale });
    }
    const upcoming = Object.values(meetings)
      .filter((m) => m.remindMin > 0)
      .map((m) => {
        const start = toDate(m.date, m.time);
        return start ? { m, at: start.getTime() - m.remindMin * 60000 } : null;
      })
      .filter((x): x is { m: ChatMeeting; at: number } => x !== null && x.at > now.getTime() + 500);
    if (upcoming.length === 0) return;

    const permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') return;

    await LocalNotifications.schedule({
      notifications: upcoming.map(({ m, at }) => ({
        id: meetingNotifId(m.chatId),
        title: `Meeting · ${m.chatTitle}`,
        body: `${m.note ? `${m.note} · ` : ''}${m.time} – ${meetingEndTime(m)}`,
        sound: 'default',
        schedule: { at: new Date(at), allowWhileIdle: true },
        extra: { chatMeeting: true, chatId: m.chatId },
      })),
    });
  } catch (err) {
    console.warn('[Chat Meetings] Reminder sync skipped:', err);
  }
}
