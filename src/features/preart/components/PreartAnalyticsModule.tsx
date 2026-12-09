import React, { useEffect, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { analyticsService, visualizeService } from '../services/preartServices';
import { PreartPeriod } from './PreartPeriodPickerModal';

interface Props {
  siteCode: string;
  period?: PreartPeriod;
  mode: 'visualize' | 'country-analytics' | 'documents';
}

const KH_INDICATOR_LABELS: Record<string, string> = {
  '01_active_art_previous': '1. ចំនួនអ្នកជំងឺ ART សកម្មដល់ចុងត្រីមាសមុន',
  '02_active_pre_art_previous': '2. ចំនួនអ្នកជំងឺ Pre-ART សកម្មដល់ចុងត្រីមាសមុន',
  '03_newly_enrolled': '3. ចំនួនអ្នកជំងឺចុះឈ្មោះថ្មី',
  '04_retested_positive': '4. ចំនួនអ្នកជំងឺដែលវិជ្ជមានពីតេស្តបញ្ជាក់',
  '05_newly_initiated': '5. ចំនួនអ្នកជំងឺចាប់ផ្តើមព្យាបាលដោយ ARV ថ្មី',
  '05.1.1_art_same_day': '5.1.1. ក្នុងថ្ងៃតែមួយ',
  '05.1.2_art_1_7_days': '5.1.2. ពី ១ ទៅ ៧ ថ្ងៃ',
  '05.1.3_art_over_7_days': '5.1.3. ច្រើនជាង ៧ ថ្ងៃ',
  '05.2_art_with_tld': '5.2. ចាប់ផ្តើម ART ដោយ TLD',
  '05.3_art_pregnant': '5.3. ចំនួនអ្នកជំងឺ ART ថ្មីដែលមានផ្ទៃពោះ',
  '06_transfer_in': '6. បញ្ជូនចូល',
  '07_lost_and_return': '7. បោះបង់ហើយត្រឡប់',
  '08_tpt_new_start': '8. ចំនួនអ្នកជំងឺចាប់ផ្តើម TPT ក្នុងត្រីមាសនេះ',
  '09.1_dead': '9.1. ស្លាប់',
  '09.2_lost_to_followup': '9.2. បោះបង់',
  '09.3_transfer_out': '9.3. ផ្ទេរចេញ',
  '10_active_pre_art': '10. Pre-ART សកម្ម',
  '11_active_art_current': '11. ART សកម្ម',
  '11.1_eligible_mmd': '11.1. សមស្រប MMD',
  '11.2_mmd': '11.2. MMD',
  '11.3_tld': '11.3. TLD',
  '11.4_tpt_start': '11.4. ចាប់ផ្តើម TPT',
  '11.5_tpt_complete': '11.5. បញ្ចប់ TPT',
  '11.5.1_started_art_over_6m': '11.5.1. ចាប់ផ្តើម ART > 6M',
  '11.6_eligible_vl_test': '11.6. សមស្របតេស្ត VL',
  '11.7_vl_tested_12m': '11.7. VL ក្នុង 12M',
  '11.8_vl_suppression': '11.8. VL បង្ក្រាប',
  '11.9_eligible_eac_high_vl': '11.9. សមស្រប EAC',
  '11.10_eac_session_1': '11.10. EAC 1',
  '11.11_eac_session_2': '11.11. EAC 2',
  '11.12_eac_session_3': '11.12. EAC 3',
  '11.13_vl_followup_6m_after_eac': '11.13. VL តាមដាន ≤6M',
  '11.14_vl_followup_6m_apart_high_vl': '11.14. VL តាមដាន ≥6M',
};

function formatIndicatorLabel(item: any, idx: number): string {
  const id = String(item.id || item.indicatorId || '');
  if (id && KH_INDICATOR_LABELS[id]) return KH_INDICATOR_LABELS[id];
  const raw = item.label || item.name || item.title;
  if (raw && String(raw).trim()) return String(raw).trim();
  if (!id) return `សូចនាករ ${idx + 1}`;
  return id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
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

export default function PreartAnalyticsModule({ siteCode, period, mode }: Props) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'chart'>('table');
  const [runResult, setRunResult] = useState<any>(null);
  const [running, setRunning] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    setRunResult(null);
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

  useEffect(() => {
    load();
  }, [siteCode, mode]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const runSelected = async (idsToRun?: string[]) => {
    const ids = idsToRun || selectedIds;
    if (mode !== 'visualize' || ids.length === 0) return;
    if (idsToRun) setSelectedIds(idsToRun);
    setRunning(true);
    setRunResult(null);
    try {
      const res = await visualizeService.run({
        indicatorId: ids[0],
        indicatorIds: ids,
        siteCode: siteCode || 'ALL',
        periodType: period?.type || 'quarter',
        year: period?.year || 2026,
        periods: buildPeriodObjects(period),
      });
      setRunResult(res);
    } catch (err: any) {
      setRunResult({ error: err?.message || 'Failed to run indicator' });
    } finally {
      setRunning(false);
    }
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

  if (runResult) {
    const resultRows: any[] = Array.isArray(runResult)
      ? runResult
      : runResult?.rows || runResult?.data || runResult?.results || [];

    const totalSum = resultRows.reduce(
      (acc, r) => acc + Number(r.total ?? r.value ?? r.count ?? 0),
      0
    );
    const maleSum = resultRows.reduce((acc, r) => acc + Number(r.male ?? 0), 0);
    const femaleSum = resultRows.reduce((acc, r) => acc + Number(r.female ?? 0), 0);
    const hasSex = maleSum > 0 || femaleSum > 0;
    const maxVal = Math.max(
      1,
      ...resultRows.map((r) => Number(r.total ?? r.value ?? r.count ?? 0))
    );

    const activeLabel =
      selectedIds.length === 1
        ? (() => {
            const found = list.find((it) => (it.id || it.indicatorId) === selectedIds[0]);
            return found ? formatIndicatorLabel(found, 0) : selectedIds[0];
          })()
        : `${selectedIds.length} indicator(s)`;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-tg-text-hint truncate">
            {siteCode || 'Cambodia'} · {period?.values?.join(', ') || period?.year || ''}
          </div>
          <button
            type="button"
            onClick={() => setRunResult(null)}
            className="text-xs font-medium text-tg-blue hover:underline shrink-0"
          >
            ផ្លាស់ប្តូរសូចនាករ
          </button>
        </div>

        {!runResult?.error && resultRows.length > 0 && (
          <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4 space-y-3">
            <div className="text-xs font-medium text-tg-text-hint truncate">{activeLabel}</div>
            <div className="text-3xl font-bold text-tg-blue">
              {totalSum.toLocaleString()}
            </div>
            {hasSex && (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[11px] text-tg-text-hint">
                  <span>ប្រុស: {maleSum.toLocaleString()} ({Math.round((maleSum / Math.max(1, maleSum + femaleSum)) * 100)}%)</span>
                  <span>ស្រី: {femaleSum.toLocaleString()} ({Math.round((femaleSum / Math.max(1, maleSum + femaleSum)) * 100)}%)</span>
                </div>
                <div className="h-2 w-full rounded-full bg-tg-bg overflow-hidden flex">
                  <div
                    className="h-full bg-tg-blue"
                    style={{ width: `${(maleSum / Math.max(1, maleSum + femaleSum)) * 100}%` }}
                  />
                  <div
                    className="h-full bg-pink-500"
                    style={{ width: `${(femaleSum / Math.max(1, maleSum + femaleSum)) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {running ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-tg-blue" />
          </div>
        ) : runResult?.error ? (
          <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-8 text-center space-y-2">
            <div className="text-sm font-medium text-tg-text">ពុំមានទិន្នន័យបង្ហាញ</div>
            <div className="text-xs text-tg-text-hint">
              សូមជ្រើសរើសមូលដ្ឋាន និងរយៈពេល រួចដំណើរការសូចនាករ។
            </div>
          </div>
        ) : resultRows.length > 0 ? (
          <div className="space-y-2.5">
            <div className="flex justify-end">
              <div className="inline-flex rounded-xl border border-tg-border/15 bg-tg-surface p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-1 rounded-lg font-medium ${
                    viewMode === 'table' ? 'bg-tg-blue text-white' : 'text-tg-text-hint'
                  }`}
                >
                  តារាង
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('chart')}
                  className={`px-3 py-1 rounded-lg font-medium ${
                    viewMode === 'chart' ? 'bg-tg-blue text-white' : 'text-tg-text-hint'
                  }`}
                >
                  ក្រាហ្វិក
                </button>
              </div>
            </div>

            {viewMode === 'table' ? (
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
                {resultRows.slice(0, 50).map((row: any, idx: number) => (
                  <div key={idx} className="px-4 py-3 text-xs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {row.periodLabel || row.period || row.label || row.name || row.siteName || row.province || row.indicatorId || `Row ${idx + 1}`}
                      </div>
                      {(row.male !== undefined || row.female !== undefined) && (
                        <div className="text-[11px] text-tg-text-hint">
                          M: {row.male ?? 0} · F: {row.female ?? 0}
                        </div>
                      )}
                    </div>
                    <span className="font-semibold text-tg-blue shrink-0 text-sm">
                      {Number(row.total ?? row.value ?? row.count ?? 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4 space-y-3">
                {resultRows.slice(0, 20).map((row: any, idx: number) => {
                  const val = Number(row.total ?? row.value ?? row.count ?? 0);
                  const pct = Math.max(4, Math.round((val / maxVal) * 100));
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium truncate">
                          {row.periodLabel || row.period || row.label || row.name || row.siteName || `Row ${idx + 1}`}
                        </span>
                        <span className="font-semibold text-tg-blue">{val.toLocaleString()}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-tg-bg overflow-hidden">
                        <div className="h-full rounded-full bg-tg-blue" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4 text-xs text-tg-text-hint">
            No data rows returned for this indicator.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-tg-blue" />
        </div>
      ) : list.length > 0 ? (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
          {list.slice(0, 60).map((item: any, idx: number) => (
            <button
              key={item.id || idx}
              type="button"
              onClick={() =>
                mode === 'visualize'
                  ? runSelected([item.id || item.indicatorId])
                  : undefined
              }
              className="w-full text-left px-4 py-3 text-xs flex items-center justify-between gap-3 hover:bg-tg-bg/60 transition-colors"
            >
              <div className="min-w-0">
                <div className="font-medium text-sm truncate">
                  {formatIndicatorLabel(item, idx)}
                </div>
                <div className="text-tg-text-hint truncate">
                  {item.description ||
                    [item.program, item.chapter ? `Ch. ${item.chapter}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                </div>
              </div>
              {mode === 'visualize' ? (
                <Play className="w-4 h-4 text-tg-blue shrink-0" />
              ) : (
                item.value !== undefined && (
                  <span className="font-semibold text-tg-blue shrink-0">
                    {String(item.value)}
                  </span>
                )
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-6 text-center text-xs text-tg-text-hint">
          No items available.
        </div>
      )}
    </div>
  );
}
