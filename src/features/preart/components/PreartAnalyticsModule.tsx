import React, { useEffect, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { analyticsService, visualizeService } from '../services/preartServices';
import { PreartPeriod } from './PreartPeriodPickerModal';

interface Props {
  siteCode: string;
  period?: PreartPeriod;
  mode: 'visualize' | 'country-analytics' | 'documents';
}

function formatIndicatorLabel(item: any, idx: number): string {
  const raw = item.label || item.name || item.title;
  if (raw && String(raw).trim()) return String(raw).trim();
  const id = String(item.id || item.indicatorId || '');
  if (!id) return `Item ${idx + 1}`;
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
            Change Indicators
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
                  <span>Male: {maleSum.toLocaleString()} ({Math.round((maleSum / Math.max(1, maleSum + femaleSum)) * 100)}%)</span>
                  <span>Female: {femaleSum.toLocaleString()} ({Math.round((femaleSum / Math.max(1, maleSum + femaleSum)) * 100)}%)</span>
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
            <div className="text-sm font-medium text-tg-text">No data to display</div>
            <div className="text-xs text-tg-text-hint">
              Please select a site and period above, then run an indicator.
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
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('chart')}
                  className={`px-3 py-1 rounded-lg font-medium ${
                    viewMode === 'chart' ? 'bg-tg-blue text-white' : 'text-tg-text-hint'
                  }`}
                >
                  Chart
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
