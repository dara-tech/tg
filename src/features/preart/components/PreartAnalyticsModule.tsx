import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ListFilter, Loader2, Play, Search, X } from 'lucide-react';
import { analyticsService, visualizeService } from '../services/preartServices';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { PreartPeriod } from './PreartPeriodPickerModal';
import { ErrorText, PreartErrorNotice } from './PreartErrorNotice';
import {
  KH_INDICATOR_LABELS,
  formatIndicatorLabel,
  splitIndicatorLabel,
} from './preartIndicators';

interface Props {
  siteCode: string;
  period?: PreartPeriod;
  mode: 'visualize' | 'country-analytics' | 'documents';
}

/** Indicator groups (same as old frontend ART_EVENT_GROUPS) */
const INDICATOR_GROUPS: { id: string; label: string; ids: string[] }[] = [
  { id: 'baseline', label: 'គោលដ្ឋាន', ids: ['01_active_art_previous', '02_active_pre_art_previous'] },
  {
    id: 'enrollment',
    label: 'ចុះឈ្មោះ / ART',
    ids: ['03_newly_enrolled', '04_retested_positive', '05_newly_initiated', '05.1.1_art_same_day', '05.1.2_art_1_7_days', '05.1.3_art_over_7_days', '05.2_art_with_tld', '05.3_art_pregnant'],
  },
  { id: 'movement', label: 'ផ្ទេរ / ត្រឡប់', ids: ['06_transfer_in', '07_lost_and_return'] },
  { id: 'outcomes', label: 'លទ្ធផល', ids: ['09.1_dead', '09.2_lost_to_followup', '09.3_transfer_out'] },
  { id: 'active', label: 'សកម្ម', ids: ['10_active_pre_art', '11_active_art_current'] },
  {
    id: 'quality',
    label: 'គុណភាពព្យាបាល',
    ids: ['08_tpt_new_start', '11.1_eligible_mmd', '11.2_mmd', '11.3_tld', '11.4_tpt_start', '11.4.1_tpt_new_start', '11.5_tpt_complete'],
  },
  {
    id: 'vl_eac',
    label: 'VL / EAC',
    ids: ['11.5.1_started_art_over_6m', '11.6_eligible_vl_test', '11.7_vl_tested_12m', '11.8_vl_suppression', '11.9_eligible_eac_high_vl', '11.10_eac_session_1', '11.11_eac_session_2', '11.12_eac_session_3', '11.13_vl_followup_6m_after_eac', '11.14_vl_followup_6m_apart_high_vl'],
  },
];

const PROGRAM_LABELS: Record<string, string> = {
  'adult-child': 'មនុស្សពេញវ័យ និងកុមារ',
  infant: 'ទារក (Infant)',
  pntt: 'PNTT',
};

const SEX_COLORS = { male: '#2AABEE', female: '#C084FC' };

function toNum(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function buildPeriodObjects(period?: PreartPeriod) {
  const year = period?.year || new Date().getFullYear();
  const vals = period?.values?.length ? period.values : [`Q4 ${year}`];
  const pad = (n: number) => String(n).padStart(2, '0');
  const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

  return vals.map((label) => {
    const qMatch = /^Q([1-4])\s+(\d{4})$/i.exec(label);
    if (qMatch) {
      const q = Number(qMatch[1]);
      const y = Number(qMatch[2]);
      if (q === 1) return { label, startDate: `${y}-01-01`, endDate: `${y}-03-31`, previousEndDate: `${y - 1}-12-31` };
      if (q === 2) return { label, startDate: `${y}-04-01`, endDate: `${y}-06-30`, previousEndDate: `${y}-03-31` };
      if (q === 3) return { label, startDate: `${y}-07-01`, endDate: `${y}-09-30`, previousEndDate: `${y}-06-30` };
      return { label, startDate: `${y}-10-01`, endDate: `${y}-12-31`, previousEndDate: `${y}-09-30` };
    }
    const yMatch = /^(\d{4})$/.exec(label);
    if (yMatch) {
      const y = Number(yMatch[1]);
      return { label, startDate: `${y}-01-01`, endDate: `${y}-12-31`, previousEndDate: `${y - 1}-12-31` };
    }
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mMatch = /^([A-Za-z]{3})\s+(\d{4})$/.exec(label);
    if (mMatch) {
      const mIdx = months.findIndex((m) => m.toLowerCase() === mMatch[1].toLowerCase()) + 1;
      const y = Number(mMatch[2]);
      if (mIdx >= 1) {
        const prevY = mIdx === 1 ? y - 1 : y;
        const prevM = mIdx === 1 ? 12 : mIdx - 1;
        return {
          label,
          startDate: `${y}-${pad(mIdx)}-01`,
          endDate: `${y}-${pad(mIdx)}-${pad(lastDay(y, mIdx))}`,
          previousEndDate: `${prevY}-${pad(prevM)}-${pad(lastDay(prevY, prevM))}`,
        };
      }
    }
    return { label, startDate: `${year}-10-01`, endDate: `${year}-12-31`, previousEndDate: `${year}-09-30` };
  });
}

function FilterRow({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-tg-surface active:bg-tg-surface ${
        selected ? 'text-tg-blue' : 'text-tg-text'
      }`}
    >
      <span className={`min-w-0 truncate text-[13px] ${selected ? 'font-semibold' : 'font-medium'}`}>
        {label}
      </span>
      {selected && <Check className="h-4 w-4 shrink-0" />}
    </button>
  );
}

export default function PreartAnalyticsModule({ siteCode, period, mode }: Props) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [resultsById, setResultsById] = useState<Record<string, any>>({});
  const [runningIds, setRunningIds] = useState<string[]>([]);
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  // Stable key so a new period object with same values doesn't re-trigger
  const periodKey = JSON.stringify({ t: period?.type, y: period?.year, v: period?.values || [] });
  const paramsRef = useRef({ siteCode, period });
  paramsRef.current = { siteCode, period };
  const requestSeq = useRef(0);

  const load = async () => {
    setLoading(true);
    setError(null);
    setExpandedIds([]);
    setResultsById({});
    try {
      if (mode === 'visualize') {
        const res = await visualizeService.getCatalog();
        setData(res);
      } else if (mode === 'country-analytics') {
        const res = await analyticsService.getCountry(siteCode ? { siteCode } : undefined);
        setData(res);
      } else {
        const res = await analyticsService.getQueryReference();
        setData(res);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  // Catalog only reloads when the module changes (country analytics also depends on site)
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, mode === 'country-analytics' ? siteCode : '']);

  const runOne = async (id: string, seq: number) => {
    const { siteCode: sc, period: p } = paramsRef.current;
    setRunningIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    try {
      const res = await visualizeService.run({
        indicatorId: id,
        indicatorIds: [id],
        siteCode: sc || 'ALL',
        periodType: p?.type || 'quarter',
        year: p?.year || new Date().getFullYear(),
        periods: buildPeriodObjects(p),
      });
      if (seq !== requestSeq.current) return; // stale (site/period changed)
      setResultsById((prev) => ({ ...prev, [id]: res }));
    } catch (err: any) {
      if (seq !== requestSeq.current) return;
      setResultsById((prev) => ({ ...prev, [id]: { error: err?.message || 'Error' } }));
    } finally {
      if (seq === requestSeq.current) {
        setRunningIds((prev) => prev.filter((x) => x !== id));
      }
    }
  };

  /** Run several indicators with limited concurrency */
  const runMany = async (ids: string[]) => {
    const seq = requestSeq.current;
    const queue = [...ids];
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) {
        const next = queue.shift();
        if (next) await runOne(next, seq);
      }
    });
    await Promise.all(workers);
  };

  // When site/period changes: keep the list and open rows, just re-run them quietly (no flicker)
  useEffect(() => {
    if (mode !== 'visualize') return;
    requestSeq.current += 1;
    setRunningIds([]);
    setResultsById({});
    if (expandedIds.length) runMany(expandedIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteCode, periodKey]);

  const toggleIndicator = (item: any, idx: number) => {
    if (mode !== 'visualize') return;
    const id = String(item.id || item.indicatorId || idx);
    if (expandedIds.includes(id)) {
      setExpandedIds((prev) => prev.filter((x) => x !== id));
      return;
    }
    setExpandedIds((prev) => [...prev, id]);
    if (!resultsById[id] && !runningIds.includes(id)) runMany([id]);
  };

  const list: any[] = Array.isArray(data)
    ? data
    : data?.indicators ||
      data?.catalog ||
      data?.queries ||
      data?.provinces ||
      data?.sites ||
      data?.data ||
      data?.rows ||
      [];

  const programs = Array.from(
    new Set(list.map((it) => String(it.program || '').trim()).filter(Boolean))
  );

  const activeGroup = INDICATOR_GROUPS.find((g) => g.id === groupFilter) || null;
  const listIds = new Set(list.map((it) => String(it.id || it.indicatorId || '')));
  const availableGroups = INDICATOR_GROUPS.filter((g) => g.ids.some((id) => listIds.has(id)));

  const filteredList = (
    activeGroup
      ? list.filter((it) => activeGroup.ids.includes(String(it.id || it.indicatorId || '')))
      : programFilter === 'all'
      ? list
      : list.filter((it) => String(it.program || '').trim() === programFilter)
  )
    .slice()
    .sort((a, b) =>
      String(a.id || a.indicatorId || '').localeCompare(
        String(b.id || b.indicatorId || ''),
        undefined,
        { numeric: true, sensitivity: 'base' }
      )
    );

  const normalizedQuery = query.trim().toLowerCase();
  const visibleList = normalizedQuery
    ? filteredList.filter((item, idx) => {
        const label = formatIndicatorLabel(item, idx).toLowerCase();
        const id = String(item.id || item.indicatorId || '').toLowerCase();
        return label.includes(normalizedQuery) || id.includes(normalizedQuery);
      })
    : filteredList;

  const runAllVisible = () => {
    const ids = visibleList.map((it, idx) => String(it.id || it.indicatorId || idx));
    const missing = ids.filter((id) => !resultsById[id] && !runningIds.includes(id));
    if (missing.length) runMany(missing);
  };

  const indicatorIdOf = (item: any, idx: number) => String(item.id || item.indicatorId || idx);

  const filterActive = !!groupFilter || programFilter !== 'all';
  const activeFilterLabel = activeGroup
    ? activeGroup.label
    : programFilter !== 'all'
    ? PROGRAM_LABELS[programFilter] || programFilter
    : '';
  const clearFilters = () => {
    setProgramFilter('all');
    setGroupFilter(null);
  };
  const countProgram = (p: string) =>
    p === 'all' ? list.length : list.filter((it) => String(it.program || '').trim() === p).length;

  return (
    <div className="space-y-3">
      {mode === 'visualize' && !loading && (
        <div className="space-y-2 pb-2">
          {list.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tg-text-hint/60" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ស្វែងរកសូចនាករ…"
                  className="h-10 w-full rounded-2xl border border-tg-border/15 bg-tg-surface pl-10 pr-10 text-[13px] text-tg-text outline-none transition-colors placeholder:text-tg-text-hint/60 focus:border-tg-blue/50"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-tg-text-hint/70 hover:bg-tg-border/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(true)}
                aria-label="Filter indicators"
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
                  filterActive
                    ? 'border-tg-blue/30 bg-tg-blue/10 text-tg-blue'
                    : 'border-tg-border/15 bg-tg-surface text-tg-text-hint'
                }`}
              >
                <ListFilter className="h-4 w-4" />
                {filterActive && (
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-tg-blue" />
                )}
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-tg-text-hint">
            <div className="flex min-w-0 items-center gap-2">
              {activeFilterLabel && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex max-w-[150px] shrink-0 items-center gap-1 rounded-full bg-tg-blue/10 px-2 py-0.5 text-[10px] font-semibold text-tg-blue"
                >
                  <span className="truncate">{activeFilterLabel}</span>
                  <X className="h-2.5 w-2.5 shrink-0" />
                </button>
              )}
              <span className="truncate tabular-nums">
                {visibleList.length} សូចនាករ
                {runningIds.length > 0 && (
                  <span className="text-tg-blue"> · {runningIds.length} កំពុងដំណើរការ</span>
                )}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {expandedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedIds([])}
                  className="font-medium hover:text-tg-text-secondary"
                >
                  បិទទាំងអស់
                </button>
              )}
              {visibleList.length > 0 && (
                <button
                  type="button"
                  onClick={runAllVisible}
                  className="inline-flex items-center gap-1 font-semibold text-tg-blue"
                >
                  <Play className="h-3 w-3" />
                  ដំណើរការទាំងអស់
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {error && <PreartErrorNotice message={error} onRetry={load} />}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-[52px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface"
            />
          ))}
        </div>
      ) : visibleList.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-tg-border/15 bg-tg-surface">
          {visibleList.slice(0, 60).map((item: any, idx: number) => {
            const id = indicatorIdOf(item, idx);
            const label = formatIndicatorLabel(item, idx);
            const { code, title } = splitIndicatorLabel(label);
            const isOpen = mode === 'visualize' && expandedIds.includes(id);
            const res = resultsById[id];
            const isRunning = runningIds.includes(id) || (isOpen && !res);
            const hasResult = !!res && !res?.error;
            const rows: any[] = Array.isArray(res)
              ? res
              : res?.rows || res?.data || res?.results || [];

            return (
              <div key={id} className="border-b border-tg-border/10 last:border-b-0">
                <button
                  type="button"
                  onClick={() => toggleIndicator(item, idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-tg-bg/40 active:bg-tg-bg/60"
                >
                  <span className="mt-px w-9 shrink-0 text-[10px] font-semibold leading-5 tabular-nums text-tg-text-hint/70">
                    {code || String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium leading-[18px] text-tg-text">
                    {title}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 pt-1">
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-tg-blue" />
                    ) : hasResult && !isOpen ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-tg-green" />
                    ) : null}
                    {mode === 'visualize' ? (
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-tg-text-hint/60 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    ) : (
                      item.value !== undefined && (
                        <span className="text-[13px] font-semibold tabular-nums text-tg-blue">
                          {String(item.value)}
                        </span>
                      )
                    )}
                  </span>
                </button>

                {mode === 'visualize' && (
                  <div
                    className={`grid transition-all duration-200 ease-out ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="mx-3 mb-2.5 rounded-xl border border-tg-border/10 bg-tg-bg/50 px-3.5 py-3">
                        {isRunning ? (
                          <div className="space-y-2.5">
                            <div className="h-2.5 w-2/3 animate-pulse rounded-full bg-tg-border/20" />
                            <div className="h-1 animate-pulse rounded-full bg-tg-border/15" />
                          </div>
                        ) : res?.error ? (
                          <div className="space-y-2">
                            <ErrorText message={String(res.error)} />
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => runMany([id])}
                                className="text-[11px] font-semibold text-tg-blue"
                              >
                                ព្យាយាមម្ដងទៀត
                              </button>
                            </div>
                          </div>
                        ) : rows.length === 0 ? (
                          <div className="py-1 text-xs text-tg-text-hint">ពុំមានទិន្នន័យបង្ហាញ</div>
                        ) : (
                          <div className="divide-y divide-tg-border/10">
                            {rows.slice(0, 20).map((row: any, rIdx: number) => {
                              const male = row.male !== undefined && row.male !== null ? toNum(row.male) : null;
                              const female = row.female !== undefined && row.female !== null ? toNum(row.female) : null;
                              const mfTotal = (male ?? 0) + (female ?? 0);
                              let total = toNum(row.total ?? row.value ?? row.count);
                              if (!total && mfTotal) total = mfTotal;
                              const mPct = mfTotal > 0 ? ((male ?? 0) / mfTotal) * 100 : 0;

                              return (
                                <div key={rIdx} className="py-2.5 first:pt-0.5 last:pb-0.5">
                                  <div className="flex items-baseline justify-between gap-3">
                                    <span className="truncate text-[11px] font-medium text-tg-text-secondary">
                                      {row.periodLabel ||
                                        row.period ||
                                        row.label ||
                                        row.name ||
                                        `លទ្ធផល ${rIdx + 1}`}
                                    </span>
                                    <span className="text-sm font-bold tabular-nums text-tg-text">
                                      {total.toLocaleString()}
                                    </span>
                                  </div>
                                  {mfTotal > 0 && (
                                    <>
                                      <div className="mt-1.5 flex h-1 w-full overflow-hidden rounded-full bg-tg-border/15">
                                        <span
                                          className="h-full rounded-full transition-[width] duration-300"
                                          style={{ width: `${mPct}%`, backgroundColor: SEX_COLORS.male }}
                                        />
                                        <span
                                          className="h-full rounded-full transition-[width] duration-300"
                                          style={{ width: `${100 - mPct}%`, backgroundColor: SEX_COLORS.female }}
                                        />
                                      </div>
                                      <div className="mt-1 flex items-center gap-3 text-[10px] text-tg-text-hint">
                                        <span className="inline-flex items-center gap-1">
                                          <span
                                            className="h-1 w-1 rounded-full"
                                            style={{ backgroundColor: SEX_COLORS.male }}
                                          />
                                          ប្រុស {male?.toLocaleString() ?? 0}
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                          <span
                                            className="h-1 w-1 rounded-full"
                                            style={{ backgroundColor: SEX_COLORS.female }}
                                          />
                                          ស្រី {female?.toLocaleString() ?? 0}
                                        </span>
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-tg-border/25 bg-tg-surface/50 px-6 py-12 text-center">
          <Search className="h-5 w-5 text-tg-text-hint/50" />
          <p className="text-xs text-tg-text-hint">
            {normalizedQuery ? 'ពុំមានសូចនាករត្រូវនឹងការស្វែងរក' : 'ពុំមានទិន្នន័យបង្ហាញ'}
          </p>
        </div>
      )}

      {mode === 'visualize' && (
        <BottomSheet
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          title="តម្រងសូចនាករ"
          description="ជ្រើសកម្មវិធី ឬក្រុមសូចនាករ"
        >
          <div className="px-2 pb-6 pt-1">
            {programs.length > 1 && (
              <>
                <div className="px-2 pb-1 pt-3 text-[11px] font-semibold text-tg-text-hint">កម្មវិធី</div>
                <FilterRow
                  label={`ទាំងអស់ (${list.length})`}
                  selected={programFilter === 'all' && !groupFilter}
                  onClick={() => {
                    setProgramFilter('all');
                    setGroupFilter(null);
                    setFilterOpen(false);
                  }}
                />
                {programs.map((p) => (
                  <FilterRow
                    key={p}
                    label={`${PROGRAM_LABELS[p] || p} (${countProgram(p)})`}
                    selected={programFilter === p && !groupFilter}
                    onClick={() => {
                      setProgramFilter(p);
                      setGroupFilter(null);
                      setFilterOpen(false);
                    }}
                  />
                ))}
              </>
            )}

            {availableGroups.length > 0 && (programFilter === 'all' || programFilter === 'adult-child') && (
              <>
                <div className="px-2 pb-1 pt-4 text-[11px] font-semibold text-tg-text-hint">ក្រុមសូចនាករ</div>
                <FilterRow
                  label={`ទាំងអស់ (${listIds.size})`}
                  selected={!groupFilter}
                  onClick={() => {
                    setGroupFilter(null);
                    setFilterOpen(false);
                  }}
                />
                {availableGroups.map((g) => (
                  <FilterRow
                    key={g.id}
                    label={`${g.label} (${g.ids.filter((id) => listIds.has(id)).length})`}
                    selected={groupFilter === g.id}
                    onClick={() => {
                      setGroupFilter(g.id);
                      setProgramFilter('all');
                      setFilterOpen(false);
                    }}
                  />
                ))}
              </>
            )}
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
