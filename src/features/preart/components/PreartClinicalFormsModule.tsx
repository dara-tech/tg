import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { patient360Service } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';
import PreartRegistrationForm from './PreartRegistrationForm';
import PreartVisitForm from './PreartVisitForm';
import { ageFromDob, formatDateValue, patientStatusLabel, sexLabel } from './preartPatient360';
import { FORM_UNDER_DEVELOPMENT, scrollPreartToTop } from './preartForms';

interface Props {
  siteCode: string;
}

type FormTab = 'intake' | 'visits';
type Program = 'adult' | 'child' | 'infant';

type ActiveView =
  | { kind: 'intake'; clinicId: string }
  | { kind: 'visit'; clinicId: string; vid: string };

const PAGE_SIZE = 25;

const PROGRAMS: { id: Program; label: string }[] = [
  { id: 'adult', label: 'មនុស្សពេញវ័យ' },
  { id: 'child', label: 'កុមារ' },
  { id: 'infant', label: 'ទារក' },
];

const PROGRAM_LABELS: Record<string, string> = {
  adult: 'មនុស្សពេញវ័យ',
  child: 'កុមារ',
  infant: 'ទារក',
};

type SortDir = 'asc' | 'desc';
interface SortState<T extends string> {
  by: T;
  dir: SortDir;
}

interface SortOption<T extends string> {
  id: T;
  dir: SortDir;
  label: string;
}

const INTAKE_SORTS: SortOption<'firstVisit' | 'clinicId' | 'patientStatus' | 'province'>[] = [
  { id: 'firstVisit', dir: 'desc', label: 'ថ្មីបំផុត' },
  { id: 'firstVisit', dir: 'asc', label: 'ចាស់បំផុត' },
  { id: 'clinicId', dir: 'asc', label: 'លេខកូដ ↑' },
  { id: 'clinicId', dir: 'desc', label: 'លេខកូដ ↓' },
  { id: 'patientStatus', dir: 'asc', label: 'ស្ថានភាព ↑' },
  { id: 'patientStatus', dir: 'desc', label: 'ស្ថានភាព ↓' },
  { id: 'province', dir: 'asc', label: 'ខេត្ត ↑' },
  { id: 'province', dir: 'desc', label: 'ខេត្ត ↓' },
];

const VISIT_SORTS: SortOption<'visitDate' | 'clinicId' | 'nextAppt'>[] = [
  { id: 'visitDate', dir: 'desc', label: 'ថ្មីបំផុត' },
  { id: 'visitDate', dir: 'asc', label: 'ចាស់បំផុត' },
  { id: 'clinicId', dir: 'asc', label: 'លេខកូដ ↑' },
  { id: 'clinicId', dir: 'desc', label: 'លេខកូដ ↓' },
  { id: 'nextAppt', dir: 'asc', label: 'ណាត់ជួប ↑' },
  { id: 'nextAppt', dir: 'desc', label: 'ណាត់ជួប ↓' },
];

function listHasMore(tab: FormTab, pagination: any): boolean {
  if (!pagination) return false;
  if (tab === 'intake') return !!pagination.hasNext;
  const current = Number(pagination.currentPage ?? pagination.page ?? 1);
  const total = Number(pagination.totalPages ?? 0);
  return Number.isFinite(total) && current < total;
}

export default function PreartClinicalFormsModule({ siteCode }: Props) {
  const [tab, setTab] = useState<FormTab>('intake');
  const [program, setProgram] = useState<Program>('adult');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intakeSort, setIntakeSort] = useState<SortState<'firstVisit' | 'clinicId' | 'patientStatus' | 'province'>>(
    { by: 'firstVisit', dir: 'desc' }
  );
  const [visitSort, setVisitSort] = useState<SortState<'visitDate' | 'clinicId' | 'nextAppt'>>({
    by: 'visitDate',
    dir: 'desc',
  });
  const [sortOpen, setSortOpen] = useState(false);
  const [view, setView] = useState<ActiveView | null>(null);
  const [newVisitOpen, setNewVisitOpen] = useState(false);
  const [newVisitClinicId, setNewVisitClinicId] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 4000);
    return () => clearTimeout(t);
  }, [flash]);

  const loadList = async (targetPage: number) => {
    if (!siteCode) {
      setLoading(false);
      return;
    }
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    setLoading(true);
    setError(null);
    try {
      const sort = tab === 'intake' ? intakeSort : visitSort;
      const params: Record<string, string | number> = {
        page: targetPage,
        limit: PAGE_SIZE,
        program,
        sortBy: sort.by,
        sortDir: sort.dir,
      };
      if (debouncedQ.length >= 2) params.q = debouncedQ;

      if (tab === 'intake') {
        const res = await patient360Service.getPatients({ siteCode, ...params });
        if (seq !== seqRef.current) return;
        setRows(res?.patients || []);
        setPagination(res?.pagination || null);
      } else {
        const res = await patient360Service.getVisits(siteCode, params);
        if (seq !== seqRef.current) return;
        setRows(res?.visits || []);
        setPagination(res?.pagination || null);
      }
    } catch (err: any) {
      if (seq !== seqRef.current) return;
      setError(err?.message || 'Failed to load forms');
      setRows([]);
      setPagination(null);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    setRows([]);
    setPagination(null);
    loadList(1);
  }, [
    siteCode,
    tab,
    program,
    debouncedQ,
    intakeSort.by,
    intakeSort.dir,
    visitSort.by,
    visitSort.dir,
  ]);

  const refresh = () => loadList(1);

  const openView = (next: ActiveView) => {
    setView(next);
    scrollPreartToTop();
  };

  const closeView = () => {
    setView(null);
    scrollPreartToTop();
  };

  const handleSaved = (message: string) => {
    closeView();
    setFlash(message);
    loadList(1);
  };

  const openNewForm = () => {
    if (!siteCode) return;
    setSortOpen(false);
    if (tab === 'intake') {
      openView({ kind: 'intake', clinicId: 'new' });
    } else {
      setNewVisitClinicId('');
      setNewVisitOpen(true);
    }
  };

  const hasMore = listHasMore(tab, pagination);
  const currentPage = Number(pagination?.currentPage ?? pagination?.page ?? 1);
  const totalPages = Number(pagination?.totalPages) > 0 ? Number(pagination?.totalPages) : null;
  const canPrev = tab === 'intake' ? !!pagination?.hasPrev : currentPage > 1;
  const canNext = hasMore;
  const totalVisits =
    tab === 'visits' && Number(pagination?.totalCount) > 0
      ? Number(pagination.totalCount)
      : null;

  const sortOptions: SortOption<string>[] =
    tab === 'intake' ? INTAKE_SORTS : VISIT_SORTS;
  const activeSort: SortState<string> = tab === 'intake' ? intakeSort : visitSort;
  const sortDisplay = (
    sortOptions.find((o) => o.id === activeSort.by && o.dir === activeSort.dir) ??
    sortOptions[0]
  ).label;
  const applySort = (option: SortOption<string>) => {
    if (tab === 'intake') {
      setIntakeSort({ by: option.id as any, dir: option.dir });
    } else {
      setVisitSort({ by: option.id as any, dir: option.dir });
    }
    setSortOpen(false);
  };

  if (view) {
    if (program !== 'adult') {
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={closeView}
            className="text-[12px] font-semibold text-tg-blue"
          >
            ← ត្រឡប់ទៅបញ្ជី
          </button>
          <div className="rounded-2xl border border-tg-border/15 bg-tg-surface px-4 py-10 text-center text-[12px] text-tg-text-hint">
            {FORM_UNDER_DEVELOPMENT}
          </div>
        </div>
      );
    }
    if (view.kind === 'intake') {
      return (
        <PreartRegistrationForm
          siteCode={siteCode}
          clinicId={view.clinicId}
          onBack={closeView}
          onSaved={(clinicId) =>
            handleSaved(
              `បានរក្សាទុកការចុះឈ្មោះ #${clinicId} ដោយជោគជ័យ`
            )
          }
        />
      );
    }
    return (
      <PreartVisitForm
        siteCode={siteCode}
        clinicId={view.clinicId}
        vid={view.vid}
        onBack={closeView}
        onSaved={() => handleSaved('បានរក្សាទុកការពិនិត្យដោយជោគជ័យ')}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex w-full rounded-2xl border border-tg-border/15 bg-tg-surface p-0.5 text-xs">
        <button
          type="button"
          onClick={() => setTab('intake')}
          className={`flex-1 rounded-xl px-3 py-2 font-medium transition-colors ${
            tab === 'intake' ? 'bg-tg-blue/10 font-semibold text-tg-blue' : 'text-tg-text-hint'
          }`}
        >
          បញ្ជីចុះឈ្មោះ
        </button>
        <button
          type="button"
          onClick={() => setTab('visits')}
          className={`flex-1 rounded-xl px-3 py-2 font-medium transition-colors ${
            tab === 'visits' ? 'bg-tg-blue/10 font-semibold text-tg-blue' : 'text-tg-text-hint'
          }`}
        >
          បញ្ជីពិនិត្យ
        </button>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-hide">
          {PROGRAMS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setProgram(p.id)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                program === p.id
                  ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                  : 'border-tg-border/15 bg-tg-surface text-tg-text-hint'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openNewForm}
          disabled={!siteCode}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-tg-blue px-2.5 py-1 text-[10px] font-semibold text-white disabled:opacity-50"
        >
          <Plus className="h-3 w-3" />
          ថ្មី
        </button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tg-text-hint/60" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ស្វែងរកលេខកូដអ្នកជំងឺ…"
          className="h-10 w-full rounded-2xl border border-tg-border/15 bg-tg-surface pl-10 pr-9 text-[13px] text-tg-text outline-none transition-colors placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
        />
        {q && (
          <button
            type="button"
            onClick={() => setQ('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-tg-text-hint">
        <span className="truncate tabular-nums">
          {loading && rows.length === 0
            ? 'កំពុងផ្ទុក…'
            : tab === 'intake'
            ? `${rows.length}${hasMore ? '+' : ''} អ្នកជំងឺ`
            : `${rows.length}${hasMore ? '+' : ''} ការពិនិត្យ${
                totalVisits ? ` · ${totalVisits.toLocaleString()}` : ''
              }`}
        </span>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setNewVisitOpen(false);
              setSortOpen(true);
            }}
            className="inline-flex items-center gap-1 font-semibold text-tg-text-secondary"
          >
            <ArrowUpDown className="h-3 w-3" />
            {sortDisplay}
          </button>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-tg-blue disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            ធ្វើឱ្យស្រស់
          </button>
        </div>
      </div>

      {flash && (
        <div className="flex items-start gap-2 rounded-2xl border border-tg-green/25 bg-tg-green/10 px-4 py-2.5 text-[11px] text-tg-green">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{flash}</span>
        </div>
      )}

      {error && <PreartErrorNotice message={error} onRetry={refresh} />}

      {!siteCode ? (
        <div className="py-12 text-center text-xs text-tg-text-hint">
          សូមជ្រើសរើសទីតាំងជាមុនសិន។
        </div>
      ) : loading && rows.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-[66px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface"
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="py-12 text-center text-xs text-tg-text-hint">
          មិនមាន{tab === 'intake' ? 'អ្នកជំងឺ' : 'ការពិនិត្យ'}សម្រាប់{PROGRAM_LABELS[program]}ទេ។
        </div>
      ) : (
        <>
          <div className="divide-y divide-tg-border/10 overflow-hidden rounded-2xl border border-tg-border/15 bg-tg-surface">
            {rows.map((row, idx) => {
              if (tab === 'intake') {
                const statusCode =
                  row.patientStatus == null || row.patientStatus === ''
                    ? ''
                    : String(row.patientStatus);
                const statusClass =
                  statusCode === '1'
                    ? 'bg-tg-red/10 text-tg-red'
                    : statusCode === '0' || statusCode === '3'
                    ? 'bg-tg-text-hint/15 text-tg-text-secondary'
                    : 'bg-tg-green/15 text-tg-green';
                const vcctStatus = String(row.vcctMappingStatus || '');
                const vcctBadge =
                  vcctStatus === 'not_found'
                    ? { text: 'រកមិនឃើញ', cls: 'bg-tg-red/10 text-tg-red' }
                    : vcctStatus === 'unmapped'
                    ? { text: 'គ្មានកូដ', cls: 'bg-tg-text-hint/15 text-tg-text-secondary' }
                    : vcctStatus === 'other_site'
                    ? { text: 'ផ្សេង', cls: 'bg-tg-blue/10 text-tg-blue' }
                    : null;
                const daArt = String(row.daArt ?? '');
                const showDaArt = daArt.length >= 10 && !daArt.startsWith('1900');
                const statusDate =
                  statusCode === '0' || statusCode === '1' || statusCode === '3'
                    ? formatDateValue(row.patientStatusDate)
                    : '—';
                return (
                  <button
                    key={`${row.clinicId}-${idx}`}
                    type="button"
                    onClick={() =>
                      openView({ kind: 'intake', clinicId: String(row.clinicId) })
                    }
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-tg-bg/60"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-tg-bg px-0.5 font-mono text-[9px] font-bold tabular-nums text-tg-blue">
                      {row.clinicId}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold">
                          #{row.clinicId} · {sexLabel(row)}
                        </span>
                        <span className="shrink-0 text-[10px] tabular-nums text-tg-text-hint">
                          {formatDateValue(row.firstVisit)}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-tg-text-hint">
                        {row.programLabel || PROGRAM_LABELS[row.program] || '—'} ·{' '}
                        {ageFromDob(row.dateOfBirth)}
                        {row.province ? ` · ${row.province}` : ''}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${statusClass}`}
                        >
                          {patientStatusLabel(row)}
                          {statusDate !== '—' ? ` · ${statusDate}` : ''}
                        </span>
                        {row.artNumber ? (
                          <span className="rounded-full bg-tg-blue/10 px-2 py-0.5 text-[9px] font-semibold text-tg-blue">
                            ART {row.artNumber}
                          </span>
                        ) : null}
                        {showDaArt ? (
                          <span className="rounded-full bg-tg-bg px-2 py-0.5 text-[9px] font-semibold text-tg-text-hint">
                            DA {daArt.slice(0, 10)}
                          </span>
                        ) : null}
                        {row.vcctCode ? (
                          <span className="rounded-full bg-tg-bg px-2 py-0.5 text-[9px] font-semibold text-tg-text-hint">
                            VCCT {row.vcctCode}
                            {row.vcctSiteCode ? ` @${row.vcctSiteCode}` : ''}
                          </span>
                        ) : null}
                        {vcctBadge ? (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${vcctBadge.cls}`}
                          >
                            {vcctBadge.text}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              }
              return (
                <button
                  key={`${row.vid}-${idx}`}
                  type="button"
                  onClick={() =>
                    openView({
                      kind: 'visit',
                      clinicId: String(row.clinicId),
                      vid: String(row.vid),
                    })
                  }
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-tg-bg/60"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-tg-bg px-0.5 font-mono text-[9px] font-bold tabular-nums text-tg-blue">
                    {row.clinicId}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold">
                        #{row.clinicId} · {row.sexLabel || sexLabel(row)}
                      </span>
                      <span className="shrink-0 text-[10px] tabular-nums text-tg-text-hint">
                        {formatDateValue(row.visitDate)}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-tg-text-hint">
                      {row.visitTypeLabel || '—'}
                      {row.artNumber ? ` · ART ${row.artNumber}` : ''}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-tg-bg px-2 py-0.5 text-[9px] font-semibold text-tg-text-hint">
                        {PROGRAM_LABELS[row.program] || row.program || '—'}
                      </span>
                      {row.nextAppt ? (
                        <span className="rounded-full bg-tg-blue/10 px-2 py-0.5 text-[9px] font-semibold text-tg-blue">
                          ណាត់ {formatDateValue(row.nextAppt)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-tg-border/15 bg-tg-surface px-2 py-1.5">
            <button
              type="button"
              onClick={() => loadList(Math.max(1, currentPage - 1))}
              disabled={!canPrev || loading}
              className="flex h-8 w-8 items-center justify-center rounded-full text-tg-text-secondary transition-colors hover:bg-tg-bg disabled:opacity-30"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-[11px] font-semibold tabular-nums text-tg-text-secondary">
              ទំព័រ {currentPage}
              {totalPages ? `/${totalPages}` : ''}
            </span>
            <button
              type="button"
              onClick={() => loadList(currentPage + 1)}
              disabled={!canNext || loading}
              className="flex h-8 w-8 items-center justify-center rounded-full text-tg-text-secondary transition-colors hover:bg-tg-bg disabled:opacity-30"
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </>
      )}

      {sortOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center"
          onClick={() => setSortOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-tg-border/15 bg-tg-surface pb-[env(safe-area-inset-bottom)] sm:max-w-md sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-tg-border/15 px-4 py-3.5">
              <div>
                <h2 className="text-base font-semibold">តម្រៀបតាម</h2>
                <p className="text-xs text-tg-text-hint">
                  {tab === 'intake' ? 'បញ្ជីចុះឈ្មោះ' : 'បញ្ជីពិនិត្យ'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSortOpen(false)}
                className="rounded-full p-1.5 hover:bg-tg-bg"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] space-y-1 overflow-y-auto p-3">
              {sortOptions.map((opt) => {
                const active = opt.id === activeSort.by && opt.dir === activeSort.dir;
                return (
                  <button
                    key={`${opt.id}-${opt.dir}`}
                    type="button"
                    onClick={() => applySort(opt)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[12px] font-medium transition-colors ${
                      active ? 'bg-tg-blue/10 text-tg-blue' : 'text-tg-text-secondary hover:bg-tg-bg'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {newVisitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center"
          onClick={() => setNewVisitOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-tg-border/15 bg-tg-surface pb-[env(safe-area-inset-bottom)] sm:max-w-md sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-tg-border/15 px-4 py-3.5">
              <div>
                <h2 className="text-base font-semibold">ការពិនិត្យថ្មី</h2>
                <p className="text-xs text-tg-text-hint">
                  បញ្ចូលលេខកូដអ្នកជំងឺ ({PROGRAM_LABELS[program]})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewVisitOpen(false)}
                className="rounded-full p-1.5 hover:bg-tg-bg"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <input
                type="text"
                value={newVisitClinicId}
                onChange={(e) => setNewVisitClinicId(e.target.value)}
                placeholder="លេខកូដអ្នកជំងឺ ឧ. 2830"
                className="h-10 w-full rounded-xl border border-tg-border/15 bg-tg-bg/40 px-3 text-[13px] text-tg-text outline-none placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
              />
              <button
                type="button"
                disabled={!newVisitClinicId.trim()}
                onClick={() => {
                  const clinicId = newVisitClinicId.trim();
                  setNewVisitOpen(false);
                  openView({ kind: 'visit', clinicId, vid: 'new' });
                }}
                className="w-full rounded-xl bg-tg-blue py-2.5 text-[12px] font-semibold text-white disabled:opacity-50"
              >
                បន្តទៅទម្រង់ពិនិត្យ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
