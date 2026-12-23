import { entryOf, type TimesheetEntry } from './timesheetData';
import { readLocalEventsStamp, readMirroredSnapshot } from '../calendar/calendarVault';

const CALENDAR_EVENTS_KEY = 'tg_calendar_events_v3';

interface CalendarEventLike {
  title?: unknown;
  date?: unknown;
  endDate?: unknown;
  time?: unknown;
  category?: unknown;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Every ISO day from start through end (inclusive), capped to a year for safety. */
function daySpan(startIso: string, endIso: string): string[] {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [startIso];
  const out: string[] = [];
  for (let t = start, i = 0; t <= end && i < 370; t += 86_400_000, i++) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

export type CalendarWorkMap = Record<string, string[]>;

function groupWorkEvents(parsed: unknown): CalendarWorkMap {
  if (!Array.isArray(parsed)) return {};
  const grouped: Record<string, Array<{ time: string; title: string }>> = {};
  for (const item of parsed as CalendarEventLike[]) {
    if (!item || item.category !== 'work') continue;
    const iso = typeof item.date === 'string' ? item.date.trim() : '';
    const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim() : '';
    if (!ISO_DAY.test(iso) || !title) continue;
    const rawEnd = typeof item.endDate === 'string' ? item.endDate.trim() : '';
    const endIso = ISO_DAY.test(rawEnd) && rawEnd > iso ? rawEnd : iso;
    const time = typeof item.time === 'string' ? item.time : '';
    for (const dayIso of daySpan(iso, endIso)) (grouped[dayIso] ||= []).push({ time, title });
  }
  const out: CalendarWorkMap = {};
  for (const [iso, items] of Object.entries(grouped)) {
    items.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
    out[iso] = items.map((i) => i.title);
  }
  return out;
}

export function readCalendarWorkEvents(): CalendarWorkMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CALENDAR_EVENTS_KEY);
    return raw ? groupWorkEvents(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

/**
 * A restricted iOS webview can accept a localStorage write and then discard it, which leaves the
 * volatile copy holding an older schedule than the mirror while the Calendar screen shows the
 * restored one. The stamp tells the two apart, so the fresher array wins rather than the first
 * non-empty one.
 */
export async function readCalendarWorkEventsWithVault(): Promise<CalendarWorkMap> {
  const local = readCalendarWorkEvents();
  try {
    const mirrored = await readMirroredSnapshot();
    if (!mirrored) return local;
    const localHasSchedule = Object.keys(local).length > 0;
    if (!localHasSchedule || mirrored.at > readLocalEventsStamp()) return groupWorkEvents(mirrored.events);
  } catch {
    // The volatile copy is all that could be read.
  }
  return local;
}

/**
 * A saved day only keeps the calendar out when it carries its own activity text, or when the
 * user deliberately cleared a prefilled day. Location or per-diem alone must not hide the schedule.
 */
export function fillsFromCalendar(
  saved: Record<string, TimesheetEntry>,
  iso: string,
  titles?: string[]
): boolean {
  const e = saved[iso];
  if (e?.calOff) return false;
  if (e && (e.act || '').trim()) return false;
  return Boolean(titles && titles.length > 0);
}

export function mergeCalendarWork(
  saved: Record<string, TimesheetEntry>,
  work: CalendarWorkMap
): Record<string, TimesheetEntry> {
  const dates = Object.keys(work);
  if (dates.length === 0) return saved;
  const merged: Record<string, TimesheetEntry> = { ...saved };
  for (const iso of dates) {
    const titles = work[iso];
    if (!fillsFromCalendar(saved, iso, titles)) continue;
    merged[iso] = { ...entryOf(saved, iso), act: titles.join('; ') };
  }
  return merged;
}

function actParts(act: string): string[] {
  return act
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function activityHasTitle(act: string, title: string): boolean {
  return actParts(act).includes(title);
}

export function toggleActivityTitle(act: string, title: string): string {
  const parts = actParts(act);
  const idx = parts.indexOf(title);
  if (idx >= 0) parts.splice(idx, 1);
  else parts.push(title);
  return parts.join('; ');
}
