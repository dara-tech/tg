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

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-xs text-tg-text-hint">
            {selectedIds.length} indicator(s) · {siteCode || 'Cambodia'}
          </div>
          <button
            type="button"
            onClick={() => setRunResult(null)}
            className="text-xs font-medium text-tg-blue hover:underline"
          >
            Change Indicators
          </button>
        </div>

        {running ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-tg-blue" />
          </div>
        ) : runResult?.error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
            {runResult.error}
          </div>
        ) : resultRows.length > 0 ? (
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
                  {String(row.total ?? row.value ?? row.count ?? '—')}
                </span>
              </div>
            ))}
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
