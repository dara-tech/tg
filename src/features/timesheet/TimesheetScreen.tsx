'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Loader2,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { useTimesheetStore } from '@/store/timesheet.store';
import {
  ACT_SUGGESTIONS,
  LOC_SUGGESTIONS,
  MONTH_NAMES,
  STAFF,
  cleanEntry,
  dayInfo,
  entryOf,
  fmtLong,
  fmtShort,
  hasContent,
  monthStats,
  pad2,
  parseMonth,
  timesheetNo,
  type TimesheetEntry,
} from './timesheetData';
import { assetUrl, exportTimesheetXlsx } from './timesheetExport';
import { exportTimesheetPdf } from './timesheetPdf';
import { TimesheetPreview } from './TimesheetPreview';
import {
  activityHasTitle,
  fillsFromCalendar,
  mergeCalendarWork,
  readCalendarWorkEvents,
  readCalendarWorkEventsWithVault,
  toggleActivityTitle,
  type CalendarWorkMap,
} from './timesheetCalendar';

const ICON_SRC = '/icons/timesheet.svg';

const isWideLayout = () =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches;

function pickDay(monthKey: string, entries: Record<string, TimesheetEntry>): string {
  const st = monthStats(monthKey, entries);
  return st.flagged[0] ?? `${monthKey}-01`;
}

const FOCUS_DAY_KEY = 'tg_timesheet_focus_day';

/** Reads a day focus handoff from the Calendar screen without consuming it (safe across re-renders). */
function peekPendingFocusDay(monthKey: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(FOCUS_DAY_KEY) || '';
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw.startsWith(`${monthKey}-`) ? raw : null;
  } catch {
    return null;
  }
}

function clearPendingFocusDay(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(FOCUS_DAY_KEY);
  } catch {}
}

const chipClass = (on: boolean) =>
  `rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-all active:scale-95 ${
    on
      ? 'border-emerald-500/70 bg-emerald-500/15 text-tg-text'
      : 'border-tg-border/40 bg-tg-bg text-tg-text-secondary'
  }`;

const inputClass =
  'w-full rounded-xl border border-tg-border/40 bg-tg-bg px-3 text-sm text-tg-text outline-none placeholder:text-tg-text-hint focus:border-emerald-500/60';

export default function TimesheetScreen() {
  const navigate = useNavigate();
  const storeEntries = useTimesheetStore((s) => s.entries);
  const month = useTimesheetStore((s) => s.month);
  const setMonth = useTimesheetStore((s) => s.setMonth);
  const saveEntry = useTimesheetStore((s) => s.saveEntry);

  const [calendarWork, setCalendarWork] = useState<CalendarWorkMap>(() => readCalendarWorkEvents());
  const [syncing, setSyncing] = useState(false);
  useEffect(() => {
    let active = true;
    const reload = () => {
      void readCalendarWorkEventsWithVault().then((map) => {
        if (active) setCalendarWork(map);
      });
    };
    reload();
    window.addEventListener('storage', reload);
    window.addEventListener('tg-calendar-sync', reload);
    window.addEventListener('tg-calendar-vault-sync', reload);
    return () => {
      active = false;
      window.removeEventListener('storage', reload);
      window.removeEventListener('tg-calendar-sync', reload);
      window.removeEventListener('tg-calendar-vault-sync', reload);
    };
  }, []);
  const entries = useMemo(() => mergeCalendarWork(storeEntries, calendarWork), [storeEntries, calendarWork]);

  const [selected, setSelected] = useState<string>(() => peekPendingFocusDay(month) ?? pickDay(month, entries));
  const [draft, setDraft] = useState<TimesheetEntry>(() => entryOf(entries, selected));
  const [sheet, setSheet] = useState<'editor' | 'export' | null>(null);
  const [format, setFormat] = useState<'xlsx' | 'pdf'>('xlsx');
  const [exported, setExported] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copyMsg, setCopyMsg] = useState(false);
  const [flashExport, setFlashExport] = useState(false);

  const savedTimer = useRef<number | null>(null);
  const copyTimer = useRef<number | null>(null);
  const flashTimer = useRef<number | null>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const editorBodyRef = useRef<HTMLDivElement>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (dirtyRef.current || !fillsFromCalendar(storeEntries, selected, calendarWork[selected])) return;
    const next = entryOf(entries, selected);
    setDraft((prev) =>
      prev.loc === next.loc && prev.pd === next.pd && prev.act === next.act && prev.just === next.just
        ? prev
        : next
    );
  }, [entries, selected, storeEntries, calendarWork]);

  useEffect(
    () => () => {
      if (savedTimer.current != null) window.clearTimeout(savedTimer.current);
      if (copyTimer.current != null) window.clearTimeout(copyTimer.current);
      if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    },
    []
  );

  useEffect(() => {
    const t = window.setTimeout(clearPendingFocusDay, 1200);
    return () => window.clearTimeout(t);
  }, []);

  const stats = useMemo(() => monthStats(month, entries), [month, entries]);
  const { y: year, m: monthNum } = parseMonth(month);
  const monthName = MONTH_NAMES[monthNum - 1];
  const mkNo = timesheetNo(monthNum);

  const selectedInfo = dayInfo(selected);
  const holiday = selectedInfo.holiday;
  const isSpecial = selectedInfo.weekend || Boolean(holiday);
  const claimed = hasContent(draft);
  const justFilled = Boolean((draft.just || '').trim());
  const calendarTitles = calendarWork[selected] || [];
  const fromCalendar = fillsFromCalendar(storeEntries, selected, calendarTitles);

  const clearSavedTimer = () => {
    if (savedTimer.current != null) {
      window.clearTimeout(savedTimer.current);
      savedTimer.current = null;
    }
  };

  const markDirty = () => {
    dirtyRef.current = true;
    clearSavedTimer();
    setSaved(false);
    setExported(false);
  };

  const updateDraft = (patch: Partial<TimesheetEntry>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    markDirty();
  };

  const selectDay = (iso: string, openEditor: boolean) => {
    clearSavedTimer();
    clearPendingFocusDay();
    dirtyRef.current = false;
    setSaved(false);
    setSelected(iso);
    setDraft(entryOf(entries, iso));
    setExported(false);
    if (openEditor && !isWideLayout()) {
      setSheet('editor');
      requestAnimationFrame(() => {
        if (editorBodyRef.current) editorBodyRef.current.scrollTop = 0;
      });
    }
  };

  const goMonth = (delta: number) => {
    const next = monthNum + delta;
    if (next < 1 || next > 12) return;
    const nextKey = `${year}-${pad2(next)}`;
    clearSavedTimer();
    clearPendingFocusDay();
    dirtyRef.current = false;
    setSaved(false);
    setMonth(nextKey);
    const first = pickDay(nextKey, entries);
    setSelected(first);
    setDraft(entryOf(entries, first));
    setExported(false);
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
  };

  const handleSave = () => {
    const clean = cleanEntry(draft);
    const clearedSchedule = !clean.act && calendarTitles.length > 0;
    saveEntry(selected, clearedSchedule ? { ...clean, calOff: true } : clean, calendarTitles.length > 0);
    dirtyRef.current = false;
    setDraft(clean);
    setExported(false);
    setSaved(true);
    clearSavedTimer();
    savedTimer.current = window.setTimeout(() => {
      savedTimer.current = null;
      setSaved(false);
    }, 1600);
  };

  const handleCopyPrev = () => {
    let found: TimesheetEntry | null = null;
    for (let d = selectedInfo.d - 1; d >= 1; d--) {
      const e = entryOf(entries, `${selectedInfo.y}-${pad2(selectedInfo.m)}-${pad2(d)}`);
      if (hasContent(e)) {
        found = e;
        break;
      }
    }
    if (copyTimer.current != null) window.clearTimeout(copyTimer.current);
    if (!found) {
      setCopyMsg(true);
      copyTimer.current = window.setTimeout(() => {
        copyTimer.current = null;
        setCopyMsg(false);
      }, 1200);
      return;
    }
    setDraft((prev) => ({ ...prev, loc: found.loc, pd: found.pd, act: found.act }));
    markDirty();
  };

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const map = await readCalendarWorkEventsWithVault();
      setCalendarWork(map);
      const days = Object.keys(map);
      const inMonth = days.filter((iso) => iso.startsWith(month)).length;
      if (inMonth > 0) {
        toast(`Synced ${inMonth} work ${inMonth === 1 ? 'day' : 'days'} from the calendar`, 'success');
      } else if (days.length > 0) {
        toast(`Calendar has ${days.length} work ${days.length === 1 ? 'day' : 'days'}, none in ${monthName}`, 'info');
      } else {
        toast('No work events in the calendar yet', 'info');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenExport = () => {
    if (isWideLayout()) {
      if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
      setFlashExport(true);
      flashTimer.current = window.setTimeout(() => {
        flashTimer.current = null;
        setFlashExport(false);
      }, 1200);
      return;
    }
    setSheet('export');
  };

  const handleReview = () => {
    const first = stats.flagged[0];
    if (!first) return;
    clearSavedTimer();
    dirtyRef.current = false;
    setSaved(false);
    setSelected(first);
    setDraft(entryOf(entries, first));
    setExported(false);
    if (isWideLayout()) {
      const row = listScrollRef.current?.querySelector<HTMLElement>(`button[data-iso="${first}"]`);
      row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setSheet('editor');
    requestAnimationFrame(() => {
      if (editorBodyRef.current) editorBodyRef.current.scrollTop = 0;
    });
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExported(false);
    try {
      const result =
        format === 'xlsx'
          ? await exportTimesheetXlsx(month, entries)
          : await exportTimesheetPdf(month, entries);
      if (result.status === 'failed') {
        toast('Export failed — please try again', 'error');
        return;
      }
      if (result.status === 'cancelled') return;
      setExported(true);
      toast(result.status === 'shared' ? `${result.fileName} shared` : `${result.fileName} downloaded`, 'success');
    } finally {
      setExporting(false);
    }
  };

  const pct = stats.expected ? Math.max(0, Math.min(100, Math.round((stats.recordedWork / stats.expected) * 100))) : 0;
  const complete = stats.expected > 0 && stats.recordedWork >= stats.expected;

  let pill: ReactNode;
  if (stats.flagged.length) {
    pill = (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-500">
        <AlertTriangle className="h-3 w-3" />
        {stats.flagged.length} to review
      </span>
    );
  } else if (complete) {
    pill = (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-500">
        <Check className="h-3 w-3" />
        Ready to export
      </span>
    );
  } else {
    pill = (
      <span className="inline-flex items-center rounded-full border border-tg-border/45 bg-tg-bg px-2.5 py-1 text-[11px] font-semibold text-tg-text-secondary">
        {stats.recordedDays > 0 ? 'In progress' : 'Not started'}
      </span>
    );
  }

  /* ------------------------------------------------------------------ */
  /* Day editor                                                          */
  /* ------------------------------------------------------------------ */

  const renderEditor = (mode: 'desktop' | 'sheet') => {
    const inSheet = mode === 'sheet';
    return (
      <>
        <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-3.5">
          <div className="min-w-0 flex-1">
            {!inSheet && (
              <div className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-tg-text-hint">Day editor</div>
            )}
            <h2 className="truncate text-[17px] font-bold leading-tight">{fmtLong(selected)}</h2>
          </div>
          {inSheet ? (
            <button
              type="button"
              onClick={() => setSheet(null)}
              aria-label="Close editor"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          ) : null}
        </div>

        <div
          ref={inSheet ? editorBodyRef : undefined}
          className="min-h-0 flex-1 overflow-y-auto scrollbar-hide px-4 pb-5 pt-1"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-tg-border/40 bg-tg-surface px-2.5 py-1 text-[11px] font-semibold text-tg-text-secondary">
              {selectedInfo.wdLong}
            </span>
            {holiday ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-400/35 bg-slate-400/15 px-2.5 py-1 text-[11px] font-semibold text-tg-text">
                <CalendarDays className="h-3 w-3" />
                Public holiday · {holiday}
              </span>
            ) : selectedInfo.weekend ? (
              <span className="rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-500">
                Weekend
              </span>
            ) : null}
          </div>

          {/* Location */}
          <div className="mt-3 rounded-2xl border border-tg-border/30 bg-tg-surface p-3.5">
            <div className="mb-2 text-[12px] font-semibold">Location</div>
            <input
              value={draft.loc}
              onChange={(e) => updateDraft({ loc: e.target.value })}
              autoComplete="off"
              placeholder="Where did you work?"
              aria-label="Location"
              className={`${inputClass} h-10`}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {LOC_SUGGESTIONS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => updateDraft({ loc: v })}
                  className={chipClass((draft.loc || '').trim() === v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* Per diem */}
          <div className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl border border-tg-border/30 bg-tg-surface p-3.5">
            <div className="min-w-0">
              <div className="text-[12px] font-semibold">Per diem (Y/N)</div>
              <div className="mt-0.5 text-[11px] leading-snug text-tg-text-secondary">
                Claimed for services in the field.
              </div>
            </div>
            <div
              role="group"
              aria-label="Per diem"
              className="inline-flex shrink-0 rounded-full border border-tg-border/40 bg-tg-bg p-0.5"
            >
              <button
                type="button"
                aria-pressed={draft.pd !== 'Y'}
                onClick={() => updateDraft({ pd: '' })}
                className={`h-8 min-w-[54px] rounded-full px-3 text-xs font-semibold transition-colors ${
                  draft.pd !== 'Y' ? 'bg-tg-surface text-tg-text' : 'text-tg-text-secondary'
                }`}
              >
                No
              </button>
              <button
                type="button"
                aria-pressed={draft.pd === 'Y'}
                onClick={() => updateDraft({ pd: 'Y' })}
                className={`h-8 min-w-[54px] rounded-full px-3 text-xs font-semibold transition-colors ${
                  draft.pd === 'Y' ? 'bg-emerald-500 text-white' : 'text-tg-text-secondary'
                }`}
              >
                Yes
              </button>
            </div>
          </div>

          {/* Activity */}
          <div className="mt-2.5 rounded-2xl border border-tg-border/30 bg-tg-surface p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold">Activity / Remarks</span>
              <button
                type="button"
                onClick={handleCopyPrev}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-500 transition-transform active:scale-95"
              >
                <Copy className="h-3 w-3" />
                {copyMsg ? 'No previous entry' : 'Copy previous day'}
              </button>
            </div>
            <textarea
              value={draft.act}
              onChange={(e) => updateDraft({ act: e.target.value })}
              placeholder="Report preparation, meeting, field survey, workshop…"
              aria-label="Activity or remarks"
              rows={3}
              className={`${inputClass} min-h-[78px] resize-none py-2 leading-relaxed`}
            />
            {fromCalendar ? (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium leading-none text-sky-500">
                <CalendarDays className="h-3 w-3 shrink-0" />
                Prefilled from {calendarTitles.length} calendar Work event{calendarTitles.length === 1 ? '' : 's'}
              </div>
            ) : null}
            {calendarTitles.length > 0 ? (
              <div className="mt-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-sky-500">
                  <CalendarDays className="h-3 w-3 shrink-0" />
                  From schedule
                  <span className="font-medium text-tg-text-hint">· tap to add or remove</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {calendarTitles.map((title) => (
                    <button
                      key={title}
                      type="button"
                      aria-pressed={activityHasTitle(draft.act, title)}
                      onClick={() => updateDraft({ act: toggleActivityTitle(draft.act, title) })}
                      className={chipClass(activityHasTitle(draft.act, title))}
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {holiday && !(draft.act || '').trim() ? (
              <div className="mt-2 rounded-xl border border-slate-400/30 bg-slate-400/10 px-2.5 py-2 text-[11.5px] leading-snug text-tg-text-secondary">
                The template prints <b className="font-semibold text-tg-text">{holiday}</b> in Activity/Remarks
                unless you add your own note.
              </div>
            ) : null}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ACT_SUGGESTIONS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => updateDraft({ act: v })}
                  className={chipClass((draft.act || '').trim() === v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* Justification (weekend / holiday only) */}
          {isSpecial ? (
            <div
              className={`mt-2.5 rounded-2xl border p-3.5 transition-colors ${
                justFilled
                  ? 'border-emerald-500/45 bg-emerald-500/[0.07]'
                  : claimed
                    ? 'border-amber-400/45 bg-amber-400/[0.07]'
                    : 'border-tg-border/30 bg-tg-surface'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold">Justification</span>
                <span
                  className={`text-[11px] font-semibold ${
                    claimed && !justFilled ? 'text-amber-500' : 'text-tg-text-hint'
                  }`}
                >
                  {claimed && !justFilled ? 'Required' : 'Weekend / holiday claims'}
                </span>
              </div>
              <textarea
                value={draft.just}
                onChange={(e) => updateDraft({ just: e.target.value })}
                placeholder="Why was this work claimed on a non-weekday or official holiday?"
                aria-label="Justification"
                rows={2}
                className={`${inputClass} min-h-[62px] resize-none py-2 leading-relaxed`}
              />
              <div
                className={`mt-2 flex items-start gap-1.5 text-[11.5px] leading-snug ${
                  justFilled ? 'text-emerald-500' : 'text-tg-text-secondary'
                }`}
              >
                {justFilled ? (
                  <Check className="mt-0.5 h-3 w-3 shrink-0" />
                ) : claimed ? (
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                ) : null}
                <span>
                  {justFilled
                    ? 'Justification added — this non-weekday claim is covered.'
                    : claimed
                      ? holiday
                        ? `This is a public holiday (${holiday}) — a justification is required for the claim.`
                        : 'This is a weekend day — a justification is required for the claim.'
                      : 'Only needed if work is claimed on this day.'}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-tg-border/20 bg-tg-bg px-4 pb-4 pt-2.5 safe-bottom">
          <button
            type="button"
            onClick={handleSave}
            className={`flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white transition-all active:scale-[0.985] ${
              saved
                ? 'bg-gradient-to-b from-[#2BD3A0] to-[#0E9168]'
                : 'bg-gradient-to-b from-[#129C71] to-[#0B7E59]'
            }`}
          >
            {saved ? <Check className="h-4 w-4" /> : null}
            {saved ? 'Saved' : 'Save day'}
          </button>
        </div>
      </>
    );
  };

  /* ------------------------------------------------------------------ */
  /* Export panel                                                        */
  /* ------------------------------------------------------------------ */

  const renderExport = (mode: 'desktop' | 'sheet') => {
    const inSheet = mode === 'sheet';
    const lastFmt = `${pad2(stats.total)}/${pad2(monthNum)}/${year}`;
    const fileName = `Timesheet_${monthName}_${year}.${format}`;

    const checkBubble = (kind: 'ok' | 'warn' | 'neutral', icon: ReactNode) => (
      <span
        className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
          kind === 'ok'
            ? 'bg-emerald-500/15 text-emerald-500'
            : kind === 'warn'
              ? 'bg-amber-400/15 text-amber-500'
              : 'bg-tg-bg-secondary text-tg-text-secondary'
        }`}
      >
        {icon}
      </span>
    );

    const formats: Array<{ id: 'xlsx' | 'pdf'; title: string; rec?: boolean; desc: string }> = [
      {
        id: 'xlsx',
        title: 'Excel workbook',
        rec: true,
        desc: 'Filled into the official template — logo, styles and all 12 month sheets kept.',
      },
      { id: 'pdf', title: 'PDF', desc: 'One-page A4 print-out, ready to sign and submit.' },
    ];

    return (
      <>
        <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-3.5">
          <div className="min-w-0 flex-1">
            {!inSheet ? (
              <div className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-tg-text-hint">Export</div>
            ) : null}
            <h2 className="truncate text-[17px] font-bold leading-tight">
              {inSheet ? 'Export timesheet' : `${monthName} ${year}`}
            </h2>
          </div>
          {inSheet ? (
            <button
              type="button"
              onClick={() => setSheet(null)}
              aria-label="Close export"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide px-4 pb-5 pt-1">
          {/* Template preview */}
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            aria-label={`Preview ${monthName} ${year} timesheet`}
            className="flex w-full items-center gap-3 rounded-2xl border border-tg-border/30 bg-tg-surface p-3 text-left transition-transform active:scale-[0.99]"
          >
            <div className="h-[78px] w-[62px] shrink-0 overflow-hidden rounded-lg border border-tg-border/30 bg-white p-1.5">
              <img src={assetUrl('timesheet/logo.jpg')} alt="" className="h-[22px] w-auto object-contain" />
              <div className="mt-1 h-[3px] w-[70%] rounded-full bg-slate-300" />
              <div className="mt-0.5 h-[3px] w-[50%] rounded-full bg-slate-200" />
              <div className="mt-1.5 grid grid-cols-7 gap-[2px]">
                {stats.days.map((d) => {
                  const cls = d.weekend
                    ? 'bg-amber-300'
                    : d.holiday
                      ? 'bg-slate-400'
                      : hasContent(entryOf(entries, d.iso))
                        ? 'bg-emerald-400'
                        : 'bg-slate-100';
                  return <span key={d.iso} className={`h-[3.5px] rounded-[1px] ${cls}`} />;
                })}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[12.5px] font-semibold leading-snug">Timesheet Template for 2026.xlsx</div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tg-border/40 bg-tg-bg px-2 py-0.5 text-[10px] font-bold text-tg-text-secondary">
                  <Eye className="h-3 w-3" />
                  Preview
                </span>
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-tg-text-secondary">
                Official NCHADS workbook · {monthName} {year} · {mkNo}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {['Logo kept', 'Styles kept', '12 sheets'].map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-tg-text-secondary"
                  >
                    <Check className="h-2.5 w-2.5 text-emerald-500" />
                    {b}
                  </span>
                ))}
              </div>
            </div>
          </button>

          {/* Format */}
          <div className="mb-1.5 mt-4 text-[10.5px] font-bold uppercase tracking-[0.09em] text-tg-text-hint">
            Format
          </div>
          <div role="radiogroup" aria-label="Export format" className="flex flex-col gap-2">
            {formats.map((o) => {
              const on = format === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setFormat(o.id);
                    setExported(false);
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors ${
                    on ? 'border-emerald-500/60 bg-emerald-500/[0.08]' : 'border-tg-border/30 bg-tg-surface'
                  }`}
                >
                  <span
                    className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                      on ? 'border-emerald-500' : 'border-tg-border/60'
                    }`}
                  >
                    {on ? <span className="h-2 w-2 rounded-full bg-emerald-500" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
                      {o.title}
                      {o.rec ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-emerald-500">
                          Recommended
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-tg-text-secondary">{o.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Checklist */}
          <div className="mb-1.5 mt-4 text-[10.5px] font-bold uppercase tracking-[0.09em] text-tg-text-hint">
            Before you export
          </div>
          <div className="divide-y divide-tg-border/25 overflow-hidden rounded-2xl border border-tg-border/30 bg-tg-surface">
            <div className="flex items-start gap-2.5 px-3 py-2.5">
              {checkBubble(
                complete ? 'ok' : 'warn',
                complete ? <Check className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold leading-snug">Working days recorded</div>
                <div className="text-[11px] text-tg-text-hint">Mon–Fri days minus public holidays</div>
              </div>
              <span
                className={`shrink-0 text-[12px] font-semibold tabular-nums ${complete ? '' : 'text-amber-500'}`}
              >
                {stats.recordedWork} / {stats.expected}
              </span>
            </div>

            <div className="flex items-start gap-2.5 px-3 py-2.5">
              {checkBubble('ok', <Check className="h-3 w-3" />)}
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold leading-snug">Per diem days</div>
                <div className="text-[11px] text-tg-text-hint">Written as “Y” in column 4</div>
              </div>
              <span className="shrink-0 text-[12px] font-semibold tabular-nums">
                {stats.perDiem} {stats.perDiem === 1 ? 'day' : 'days'}
              </span>
            </div>

            {stats.flagged.length ? (
              <div className="flex items-start gap-2.5 px-3 py-2.5">
                {checkBubble('warn', <AlertTriangle className="h-3 w-3" />)}
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold leading-snug">
                    Non-weekday claim needs justification
                  </div>
                  <div className="text-[11px] leading-snug text-tg-text-hint">
                    {fmtShort(stats.flagged[0])}
                    {stats.flagged.length > 1 ? ` · +${stats.flagged.length - 1} more` : ''} — add a reason or leave
                    the claim empty
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReview}
                  className="shrink-0 rounded-full border border-amber-400/45 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-500 transition-transform active:scale-95"
                >
                  Review
                </button>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 px-3 py-2.5">
                {checkBubble('ok', <Check className="h-3 w-3" />)}
                <div className="min-w-0 flex-1 text-[12.5px] font-semibold leading-snug">
                  All weekend &amp; holiday claims justified
                </div>
                <span className="shrink-0 text-[12px] font-semibold">OK</span>
              </div>
            )}

            <div className="flex items-start gap-2.5 px-3 py-2.5">
              {checkBubble('ok', <Check className="h-3 w-3" />)}
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold leading-snug">Signatures &amp; date prefilled</div>
                <div className="text-[11px] leading-snug text-tg-text-hint">
                  {STAFF.submittedBy} · {STAFF.certBy} · Date {lastFmt}
                </div>
              </div>
              <span className="shrink-0 text-[12px] font-semibold">OK</span>
            </div>

            <div className="flex items-start gap-2.5 px-3 py-2.5">
              {checkBubble('neutral', <FileText className="h-3 w-3" />)}
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold leading-snug">Contract No.</div>
                <div className="text-[11px] leading-snug text-tg-text-hint">
                  Timesheet No. {mkNo} · {monthName} {year}
                </div>
              </div>
              <span className="shrink-0 text-right text-[11px] font-semibold leading-snug">{STAFF.contract}</span>
            </div>
          </div>

          {exported ? (
            <div className="mt-3 flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/[0.08] p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#2BD3A0] to-[#0E9168] text-white">
                <Check className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold leading-snug">
                  {monthName} {year} timesheet ready
                </div>
                <div className="mt-0.5 text-[11.5px] leading-snug text-tg-text-secondary">
                  {format === 'xlsx'
                    ? `Filled into Timesheet Template for 2026.xlsx · ${fileName}`
                    : `One-page A4 print-out · ${fileName}`}
                </div>
                {stats.flagged.length ? (
                  <div className="mt-1 text-[11.5px] font-medium leading-snug text-amber-500">
                    Exported with {stats.flagged.length} claim{stats.flagged.length > 1 ? 's' : ''} still missing
                    justification.
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-tg-border/20 bg-tg-bg px-4 pb-4 pt-2.5 safe-bottom">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-tg-border/45 bg-tg-surface px-4 text-sm font-semibold text-tg-text transition-all active:scale-[0.985]"
            >
              <Eye className="h-4 w-4" />
              Preview
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white transition-all active:scale-[0.985] disabled:opacity-70 ${
                exported
                  ? 'bg-gradient-to-b from-[#2BD3A0] to-[#0E9168]'
                  : 'bg-gradient-to-b from-[#129C71] to-[#0B7E59]'
              }`}
            >
              {exporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Preparing…
                </>
              ) : exported ? (
                <>
                  <Check className="h-4 w-4" />
                  Exported · .{format}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Export {monthName} {year}
                </>
              )}
            </button>
          </div>
        </div>
      </>
    );
  };

  /* ------------------------------------------------------------------ */
  /* Layout                                                              */
  /* ------------------------------------------------------------------ */

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-tg-bg text-tg-text">
      {/* Desktop workspace header */}
      <header className="hidden h-16 shrink-0 items-center gap-3 border-b border-tg-border/15 bg-tg-bg px-5 xl:flex">
        <button
          type="button"
          onClick={() => navigate('/tools')}
          aria-label="Back to Tools"
          title="Back to Tools"
          className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] border border-tg-border/45 bg-tg-surface text-tg-text-secondary transition-colors hover:border-tg-border hover:text-tg-text"
        >
          <ChevronLeft className="h-[17px] w-[17px]" />
        </button>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-tg-border/45 bg-tg-bg-secondary p-[5px]">
          <img src={ICON_SRC} alt="" className="h-full w-full rounded-[8px] object-contain" />
        </span>
        <div className="min-w-0">
          <div className="text-[15px] font-extrabold leading-tight tracking-[-0.01em]">Timesheet</div>
          <div className="mt-px truncate text-[11.5px] text-tg-text-secondary">
            Tools / Timesheet · តារាងម៉ោងប្រចាំខែ
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-tg-border/45 bg-tg-surface px-3.5 text-[13px] font-semibold text-tg-text-secondary transition-colors hover:border-tg-border hover:text-tg-text disabled:opacity-60"
          >
            <RefreshCw className={`h-[15px] w-[15px] ${syncing ? 'animate-spin' : ''}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-tg-border/45 bg-tg-surface px-3.5 text-[13px] font-semibold text-tg-text-secondary transition-colors hover:border-tg-border hover:text-tg-text"
          >
            <Eye className="h-[15px] w-[15px]" />
            Preview
          </button>
          <button
            type="button"
            onClick={handleOpenExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-[11px] bg-gradient-to-b from-[#129C71] to-[#0B7E59] px-3.5 text-[13px] font-bold text-white transition-transform active:scale-95"
          >
            <Download className="h-[15px] w-[15px]" />
            Export
          </button>
        </div>
      </header>

      {/* Header (mobile / tablet) */}
      <div className="grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-2 border-b border-tg-border/15 bg-tg-bg/95 px-4 pb-2.5 pt-3 backdrop-blur-xl safe-top xl:hidden">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('/tools')}
            aria-label="Back to Tools"
            className="grid h-9 w-9 place-items-center rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>
        <h1 className="flex min-w-0 items-center justify-center gap-1.5 truncate text-center text-[17px] font-bold">
          <img src={ICON_SRC} alt="" className="h-[22px] w-[22px] shrink-0 rounded-[7px] object-cover" />
          Timesheet
        </h1>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            aria-label="Sync activities from the calendar"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-tg-border/40 bg-tg-surface px-2.5 text-[12px] font-semibold text-tg-text transition-transform active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`h-[14px] w-[14px] ${syncing ? 'animate-spin' : ''}`} />
            <span className="hidden min-[360px]:inline">Sync</span>
          </button>
          <button
            type="button"
            onClick={handleOpenExport}
            aria-label={`Export ${monthName} ${year}`}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/45 bg-emerald-500/10 px-3 text-[12.5px] font-semibold text-tg-text transition-transform active:scale-95"
          >
            <Download className="h-[15px] w-[15px]" />
            <span className="hidden min-[360px]:inline">Export</span>
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        <div className="mx-auto flex h-full min-h-0 w-full max-w-[1500px]">
          {/* Ledger */}
          <section className="mx-auto flex h-full min-h-0 w-full max-w-lg flex-1 flex-col xl:mx-0 xl:w-[300px] xl:max-w-none xl:flex-none xl:border-r xl:border-tg-border/15">
            <div className="shrink-0 px-4 pt-3">
              {/* Month navigation */}
              <div className="grid grid-cols-[40px_1fr_40px] items-center gap-2">
                <button
                  type="button"
                  onClick={() => goMonth(-1)}
                  disabled={monthNum === 1}
                  aria-label="Previous month"
                  className="grid h-9 w-9 place-items-center rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95 disabled:opacity-35"
                >
                  <ChevronLeft className="h-[18px] w-[18px]" />
                </button>
                <div className="text-center">
                  <div className="text-[15px] font-bold leading-tight">
                    {monthName} {year}
                  </div>
                  <div className="text-[10.5px] text-tg-text-hint">Contract 2026 · {mkNo}</div>
                </div>
                <button
                  type="button"
                  onClick={() => goMonth(1)}
                  disabled={monthNum === 12}
                  aria-label="Next month"
                  className="grid h-9 w-9 place-items-center justify-self-end rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95 disabled:opacity-35"
                >
                  <ChevronRight className="h-[18px] w-[18px]" />
                </button>
              </div>

              {/* Summary */}
              <div className="mt-3 rounded-2xl border border-tg-border/35 bg-tg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[26px] font-bold leading-none tabular-nums">
                      {stats.recordedWork}
                      <span className="text-[15px] font-semibold text-tg-text-secondary"> / {stats.expected}</span>
                    </div>
                    <div className="mt-1.5 text-[11.5px] text-tg-text-secondary">working days recorded</div>
                  </div>
                  {pill}
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-tg-bg-secondary">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-[width] duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 divide-x divide-tg-border/30">
                  <div className="text-center">
                    <b className="block text-[15px] font-bold tabular-nums leading-tight">{stats.recordedDays}</b>
                    <span className="text-[10.5px] text-tg-text-secondary">Days recorded</span>
                  </div>
                  <div className="text-center">
                    <b className="block text-[15px] font-bold tabular-nums leading-tight">{stats.perDiem}</b>
                    <span className="text-[10.5px] text-tg-text-secondary">Per diem</span>
                  </div>
                  <div className="text-center">
                    <b
                      className={`block text-[15px] font-bold tabular-nums leading-tight ${
                        stats.flagged.length ? 'text-amber-500' : ''
                      }`}
                    >
                      {stats.flagged.length}
                    </b>
                    <span className="text-[10.5px] text-tg-text-secondary">To review</span>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-tg-border/25 pt-2.5 text-[10.5px] text-tg-text-hint">
                  <span>
                    {mkNo} · Contract {STAFF.contract}
                  </span>
                  <span>
                    {stats.total} days / {stats.weekdays} working days
                  </span>
                </div>
              </div>

              {/* List header */}
              <div className="mt-3.5 flex items-center justify-between px-0.5">
                <span className="text-[12px] font-semibold text-tg-text-secondary">
                  {monthName} · {stats.total} days
                </span>
                <span className="flex items-center gap-3 text-[10.5px] text-tg-text-hint">
                  <span className="inline-flex items-center gap-1">
                    <i className="h-2 w-2 rounded-[3px] bg-amber-400" />
                    Weekend
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <i className="h-2 w-2 rounded-[3px] bg-slate-400" />
                    Holiday
                  </span>
                </span>
              </div>
            </div>

            <div
              ref={listScrollRef}
              className="mt-2 min-h-0 flex-1 overflow-y-auto scrollbar-hide px-4 pb-28 pt-0.5 xl:pb-6"
            >
              <div className="flex flex-col gap-1.5">
                {stats.days.map((day) => {
                  const e = entryOf(entries, day.iso);
                  const has = hasContent(e);
                  const flag = (day.weekend || Boolean(day.holiday)) && has && !(e.just || '').trim();
                  const fromCal = fillsFromCalendar(storeEntries, day.iso, calendarWork[day.iso]);
                  const isSel = day.iso === selected;
                  const rowCls = isSel
                    ? 'border-emerald-500/55 bg-emerald-500/[0.08]'
                    : day.holiday
                      ? 'border-slate-400/30 bg-slate-400/[0.09]'
                      : day.weekend
                        ? 'border-amber-400/25 bg-amber-400/[0.06]'
                        : 'border-tg-border/25 bg-tg-surface';

                  let actText: string;
                  let actCls = 'text-tg-text';
                  if ((e.act || '').trim()) {
                    actText = e.act.trim();
                  } else if (day.holiday) {
                    actText = day.holiday;
                    actCls = 'text-tg-text-secondary';
                  } else if (day.weekend) {
                    actText = 'Weekend';
                    actCls = 'text-tg-text-hint';
                  } else {
                    actText = 'No entry';
                    actCls = 'text-tg-text-hint';
                  }

                  return (
                    <button
                      key={day.iso}
                      type="button"
                      data-iso={day.iso}
                      onClick={() => selectDay(day.iso, true)}
                      aria-label={`${fmtLong(day.iso)}${flag ? ', needs justification' : ''}`}
                      className={`flex w-full items-center gap-3 rounded-2xl border px-2.5 py-2 text-left transition-all active:scale-[0.995] ${rowCls}`}
                    >
                      <span className="flex w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-tg-bg-secondary/70 py-1 leading-none">
                        <span className="text-[9.5px] font-bold uppercase tracking-wide text-tg-text-hint">
                          {day.wdShort}
                        </span>
                        <span
                          className={`mt-0.5 text-[15px] font-bold tabular-nums ${
                            day.weekend ? 'text-amber-500' : 'text-tg-text'
                          }`}
                        >
                          {day.d}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`text-[13px] font-medium leading-snug ${actCls}`}
                          style={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {actText}
                        </span>
                        {(e.loc || '').trim() || e.pd === 'Y' || fromCal || flag || day.holiday || (day.weekend && has) ? (
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            {(e.loc || '').trim() ? (
                              <span className="inline-flex max-w-full items-center gap-1 text-[11px] text-tg-text-secondary">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">{(e.loc || '').trim()}</span>
                              </span>
                            ) : null}
                            {e.pd === 'Y' ? (
                              <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold leading-none text-tg-text">
                                Per diem Y
                              </span>
                            ) : null}
                            {fromCal ? (
                              <span className="rounded-full border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 text-[10px] font-semibold leading-none text-sky-500">
                                From calendar
                              </span>
                            ) : null}
                            {flag ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold leading-none text-amber-500">
                                <AlertTriangle className="h-3 w-3" />
                                Needs justification
                              </span>
                            ) : day.holiday ? (
                              <span className="rounded-full border border-slate-400/35 bg-slate-400/15 px-2 py-0.5 text-[10px] font-semibold leading-none text-tg-text-secondary">
                                Holiday
                              </span>
                            ) : day.weekend && has ? (
                              <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold leading-none text-amber-500">
                                Weekend
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-tg-text-hint" />
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Editor column (large screens) */}
          <section className="hidden min-h-0 min-w-0 flex-1 flex-col border-r border-tg-border/15 xl:flex">
            {renderEditor('desktop')}
          </section>

          {/* Export column (large screens) */}
          <section
            className={`hidden min-h-0 w-[330px] shrink-0 flex-col transition-colors xl:flex ${
              flashExport ? 'bg-emerald-500/[0.06]' : ''
            }`}
          >
            {renderExport('desktop')}
          </section>
        </div>
      </div>

      {/* Bottom sheets (mobile / tablet) */}
      {sheet ? (
        <div className="absolute inset-0 z-50 xl:hidden">
          <button
            type="button"
            aria-label="Close panel"
            onClick={() => setSheet(null)}
            className="absolute inset-0 bg-black/50"
          />
          <div className="absolute inset-x-0 bottom-0 top-[64px] mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border-t border-tg-border/40 bg-tg-bg animate-slide-up">
            {sheet === 'editor' ? renderEditor('sheet') : renderExport('sheet')}
          </div>
        </div>
      ) : null}

      {/* Export preview */}
      {previewOpen ? (
        <TimesheetPreview
          month={month}
          entries={entries}
          format={format}
          exporting={exporting}
          onClose={() => setPreviewOpen(false)}
          onExport={() => {
            setPreviewOpen(false);
            void handleExport();
          }}
        />
      ) : null}
    </div>
  );
}
