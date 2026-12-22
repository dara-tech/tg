import { entryOf, type TimesheetEntry } from './timesheetData';

const CALENDAR_EVENTS_KEY = 'tg_calendar_events_v3';

interface CalendarEventLike {
  title?: unknown;
  date?: unknown;
  time?: unknown;
  category?: unknown;
}

export type CalendarWorkMap = Record<string, string[]>;

export function readCalendarWorkEvents(): CalendarWorkMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CALENDAR_EVENTS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return {};
    const grouped: Record<string, Array<{ time: string; title: string }>> = {};
    for (const item of parsed as CalendarEventLike[]) {
      if (!item || item.category !== 'work') continue;
      const iso = typeof item.date === 'string' ? item.date.trim() : '';
      const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim() : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !title) continue;
      const time = typeof item.time === 'string' ? item.time : '';
      (grouped[iso] ||= []).push({ time, title });
    }
    const out: CalendarWorkMap = {};
    for (const [iso, items] of Object.entries(grouped)) {
      items.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
      out[iso] = items.map((i) => i.title);
    }
    return out;
  } catch {
    return {};
  }
}

export function hasSavedEntry(saved: Record<string, TimesheetEntry>, iso: string): boolean {
  return Object.prototype.hasOwnProperty.call(saved, iso);
}

export function mergeCalendarWork(
  saved: Record<string, TimesheetEntry>,
  work: CalendarWorkMap
): Record<string, TimesheetEntry> {
  const dates = Object.keys(work);
  if (dates.length === 0) return saved;
  const merged: Record<string, TimesheetEntry> = { ...saved };
  for (const iso of dates) {
    if (hasSavedEntry(saved, iso)) continue;
    const titles = work[iso];
    if (!titles || titles.length === 0) continue;
    merged[iso] = { ...entryOf(saved, iso), act: titles.join('; ') };
  }
  return merged;
}
