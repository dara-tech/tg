import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { patient360Service } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';
import PreartPatient360Detail from './PreartPatient360Detail';
import {
  ageFromDob,
  countActiveP360Filters,
  formatDateValue,
  formatSortLabel,
  P360_FILTERS_EMPTY,
  P360_PROGRAM_OPTIONS,
  P360_STATUS_LABELS,
  P360Filters,
  patientStatusLabel,
  sexLabel,
} from './preartPatient360';

interface Props {
  siteCode: string;
  searchOpen?: boolean;
}

interface ProvinceOption {
  province_en: string;
  province_kh: string;
}

const PAGE_SIZE = 25;
let provincesCache: ProvinceOption[] | null = null;

const SORT_OPTIONS: { id: P360Filters['sortBy']; dir: P360Filters['sortDir']; label: string }[] = [
  { id: 'firstVisit', dir: 'desc', label: 'ថ្មីបំផុត' },
  { id: 'firstVisit', dir: 'asc', label: 'ចាស់បំផុត' },
  { id: 'clinicId', dir: 'asc', label: 'លេខកូដ ↑' },
  { id: 'clinicId', dir: 'desc', label: 'លេខកូដ ↓' },
];

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-tg-blue/10 px-2.5 py-1 text-[10px] font-semibold text-tg-blue">
      {label}
      <button type="button" onClick={onRemove} aria-label={`Remove ${label}`}>
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

export default function PreartPatient360Module({ siteCode, searchOpen = false }: Props) {
  const [filters, setFilters] = useState<P360Filters>(P360_FILTERS_EMPTY);
  const [debouncedQ, setDebouncedQ] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<P360Filters>(P360_FILTERS_EMPTY);
  const [provinces, setProvinces] = useState<ProvinceOption[]>(provincesCache || []);
  const [patients, setPatients] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ clinicId: string; program?: string } | null>(null);
  const seqRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(filters.q.trim()), 300);
    return () => clearTimeout(t);
  }, [filters.q]);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  const loadList = async (targetPage: number, append: boolean) => {
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = {
        siteCode,
        page: targetPage,
        limit: PAGE_SIZE,
        sortBy: filters.sortBy,
        sortDir: filters.sortDir,
      };
      if (filters.program) params.program = filters.program;
      if (debouncedQ.length >= 2) params.q = debouncedQ;
      if (filters.sex) params.sex = filters.sex;
      if (filters.status) params.patientStatus = filters.status;
      if (filters.province) params.province = filters.province;

      const res = await patient360Service.getPatients(params);
      if (seq !== seqRef.current) return;
      const list: any[] = res?.patients || res?.data || [];
      setPatients((prev) => (append ? [...prev, ...list] : list));
      setPagination(res?.pagination || null);
    } catch (err: any) {
      if (seq !== seqRef.current) return;
      setError(err?.message || 'Failed to load patients');
      if (!append) {
        setPatients([]);
        setPagination(null);
      }
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    if (!siteCode) return;
    loadList(1, false);
  }, [
    siteCode,
    filters.program,
    filters.sex,
    filters.status,
    filters.province,
    filters.sortBy,
    filters.sortDir,
    debouncedQ,
  ]);

  const openSheet = async () => {
    setDraft(filters);
    setSheetOpen(true);
    if (!provincesCache) {
      try {
        const res = await patient360Service.getProvinces(siteCode);
        const list: ProvinceOption[] = Array.isArray(res?.provinces) ? res.provinces : [];
        provincesCache = list;
        setProvinces(list);
      } catch {
        setProvinces([]);
      }
    }
  };

  const applyDraft = () => {
    setFilters((prev) => ({ ...draft, q: prev.q }));
    setSheetOpen(false);
  };

  const activeCount = countActiveP360Filters(filters);
  const programLabel = P360_PROGRAM_OPTIONS.find((p) => p.id === filters.program)?.label;

  if (selected) {
    return (
      <PreartPatient360Detail
        siteCode={siteCode}
        clinicId={selected.clinicId}
        initialProgram={selected.program}
        onBack={() => setSelected(null)}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tg-text-hint/60" />
        <input
          ref={inputRef}
          type="text"
          value={filters.q}
          onChange={(e) => setFilters((prev) => ({ ...prev, q: e.target.value }))}
          placeholder="ស្វែងរកលេខកូដ ឬ លេខ ART…"
          className="h-10 w-full rounded-2xl border border-tg-border/15 bg-tg-surface pl-10 pr-9 text-[13px] text-tg-text outline-none transition-colors placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
        />
        {filters.q && (
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, q: '' }))}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
        <button
          type="button"
          onClick={openSheet}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tg-border/15 bg-tg-surface px-2.5 py-1 text-[10px] font-semibold text-tg-text-secondary"
        >
          <SlidersHorizontal className="h-3 w-3" />
          តម្រង
          {activeCount > 0 && (
            <span className="rounded-full bg-tg-blue px-1.5 text-[9px] font-bold text-white">
              {activeCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            setFilters((prev) => ({
              ...prev,
              sortDir: prev.sortDir === 'desc' ? 'asc' : 'desc',
            }))
          }
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-tg-border/15 bg-tg-surface px-2.5 py-1 text-[10px] font-semibold text-tg-text-secondary"
        >
          {formatSortLabel(filters)}
        </button>
        {programLabel && (
          <FilterChip
            label={programLabel}
            onRemove={() => setFilters((prev) => ({ ...prev, program: '' }))}
          />
        )}
        {filters.sex && (
          <FilterChip
            label={filters.sex === '0' ? 'ស្រី' : 'ប្រុស'}
            onRemove={() => setFilters((prev) => ({ ...prev, sex: '' }))}
          />
        )}
        {filters.status && (
          <FilterChip
            label={P360_STATUS_LABELS[filters.status]}
            onRemove={() => setFilters((prev) => ({ ...prev, status: '' }))}
          />
        )}
        {filters.province && (
          <FilterChip
            label={filters.province}
            onRemove={() => setFilters((prev) => ({ ...prev, province: '' }))}
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-tg-text-hint">
        <span className="truncate tabular-nums">
          {loading && patients.length === 0
            ? 'កំពុងផ្ទុក…'
            : `${patients.length}${pagination?.hasNext ? '+' : ''} អ្នកជំងឺ`}
        </span>
        <button
          type="button"
          onClick={() => loadList(1, false)}
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-tg-blue disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          ធ្វើឱ្យស្រស់
        </button>
      </div>

      {error && <PreartErrorNotice message={error} onRetry={() => loadList(1, false)} />}

      {loading && patients.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-[66px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface"
            />
          ))}
        </div>
      ) : patients.length === 0 ? (
        <div className="text-center py-12 text-xs text-tg-text-hint">
          រកមិនឃើញអ្នកជំងឺ{siteCode ? ` នៅ ${siteCode}` : ''}។
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
            {patients.map((p, idx) => (
              <button
                key={`${p.clinicId}-${p.program || idx}`}
                type="button"
                onClick={() =>
                  setSelected({ clinicId: String(p.clinicId), program: p.program })
                }
                className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-tg-bg/60 transition-colors"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tg-bg font-mono text-[10px] font-bold tabular-nums text-tg-blue">
                  {p.clinicId}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold">
                      #{p.clinicId} · {sexLabel(p)}
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums text-tg-text-hint">
                      {formatDateValue(p.firstVisit)}
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-tg-text-hint">
                    {p.programLabel || p.program || '—'} · {ageFromDob(p.dateOfBirth)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {p.artNumber ? (
                      <span className="rounded-full bg-tg-blue/10 px-2 py-0.5 text-[9px] font-semibold text-tg-blue">
                        ART {p.artNumber}
                      </span>
                    ) : null}
                    {p.vcctCode ? (
                      <span className="rounded-full bg-tg-bg px-2 py-0.5 text-[9px] font-semibold text-tg-text-hint">
                        VCCT {p.vcctCode}
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                        Number(p.patientStatus) === 1
                          ? 'bg-tg-red/10 text-tg-red'
                          : 'bg-tg-bg text-tg-text-hint'
                      }`}
                    >
                      {patientStatusLabel(p)}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {pagination?.hasNext && (
            <button
              type="button"
              onClick={() => loadList((pagination?.page || 1) + 1, true)}
              disabled={loadingMore}
              className="w-full rounded-2xl border border-tg-border/15 bg-tg-surface py-2.5 text-[12px] font-semibold text-tg-blue disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {loadingMore && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              ផ្ទុកបន្ថែម
            </button>
          )}
        </>
      )}

      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-tg-border/15 bg-tg-surface pb-[env(safe-area-inset-bottom)] sm:max-w-md sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-tg-border/15 px-4 py-3.5">
              <div>
                <h2 className="text-base font-semibold">តម្រងអ្នកជំងឺ</h2>
                <p className="text-xs text-tg-text-hint">ចម្រាញ់បញ្ជីតាមកម្មវិធី ភេទ ស្ថានភាព និងខេត្ត</p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="rounded-full p-1.5 hover:bg-tg-bg"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-tg-text-secondary">កម្មវិធី</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {P360_PROGRAM_OPTIONS.map((opt) => (
                    <button
                      key={opt.id || 'all'}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, program: opt.id }))}
                      className={`rounded-xl border px-2 py-2 text-[10px] font-medium transition-colors ${
                        draft.program === opt.id
                          ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                          : 'border-tg-border/15 bg-tg-bg/40 text-tg-text-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-tg-text-secondary">ភេទ</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: '', label: 'ទាំងអស់' },
                    { id: '0', label: 'ស្រី' },
                    { id: '1', label: 'ប្រុស' },
                  ].map((opt) => (
                    <button
                      key={opt.id || 'all'}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, sex: opt.id as P360Filters['sex'] }))
                      }
                      className={`rounded-xl border px-2 py-2 text-[10px] font-medium transition-colors ${
                        draft.sex === opt.id
                          ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                          : 'border-tg-border/15 bg-tg-bg/40 text-tg-text-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-tg-text-secondary">ស្ថានភាព</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: '', label: 'ទាំងអស់' },
                    { id: '0', label: P360_STATUS_LABELS['0'] },
                    { id: '1', label: P360_STATUS_LABELS['1'] },
                    { id: '3', label: P360_STATUS_LABELS['3'] },
                  ].map((opt) => (
                    <button
                      key={opt.id || 'all'}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, status: opt.id as P360Filters['status'] }))
                      }
                      className={`rounded-xl border px-2 py-2 text-[10px] font-medium transition-colors ${
                        draft.status === opt.id
                          ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                          : 'border-tg-border/15 bg-tg-bg/40 text-tg-text-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-tg-text-secondary">ខេត្ត</div>
                <div className="relative">
                  <select
                    value={draft.province}
                    onChange={(e) => setDraft((prev) => ({ ...prev, province: e.target.value }))}
                    className="h-10 w-full appearance-none rounded-xl border border-tg-border/15 bg-tg-bg/40 px-3 pr-9 text-[12px] text-tg-text outline-none focus:border-tg-blue/50"
                  >
                    <option value="">ទាំងអស់</option>
                    {provinces.map((p) => (
                      <option key={p.province_en} value={p.province_en}>
                        {p.province_kh} ({p.province_en})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tg-text-hint" />
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-tg-text-secondary">តម្រៀប</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SORT_OPTIONS.map((opt) => {
                    const active = draft.sortBy === opt.id && draft.sortDir === opt.dir;
                    return (
                      <button
                        key={`${opt.id}-${opt.dir}`}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, sortBy: opt.id, sortDir: opt.dir }))
                        }
                        className={`rounded-xl border px-2 py-2 text-[10px] font-medium transition-colors ${
                          active
                            ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                            : 'border-tg-border/15 bg-tg-bg/40 text-tg-text-secondary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-tg-border/15 bg-tg-surface px-4 py-3">
              <button
                type="button"
                onClick={() => setDraft(P360_FILTERS_EMPTY)}
                className="rounded-xl px-3 py-1.5 text-xs font-medium text-tg-text-hint hover:bg-tg-bg"
              >
                សម្អាត
              </button>
              <button
                type="button"
                onClick={applyDraft}
                className="rounded-xl bg-tg-blue px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                អនុវត្ត
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
