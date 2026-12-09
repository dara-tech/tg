import React, { useEffect, useState } from 'react';
import { BarChart3, Globe, FolderOpen, Loader2, RefreshCw, Play, ArrowLeft } from 'lucide-react';
import { analyticsService, visualizeService } from '../services/preartServices';

interface Props {
  siteCode: string;
  mode: 'visualize' | 'country-analytics' | 'documents';
}

export default function PreartAnalyticsModule({ siteCode, mode }: Props) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndicator, setSelectedIndicator] = useState<any | null>(null);
  const [runResult, setRunResult] = useState<any>(null);
  const [running, setRunning] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    setSelectedIndicator(null);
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

  const runIndicator = async (item: any) => {
    if (mode !== 'visualize') return;
    setSelectedIndicator(item);
    setRunning(true);
    setRunResult(null);
    try {
      const res = await visualizeService.run({
        indicatorId: item.id || item.indicatorId,
        siteCode: siteCode || undefined,
      });
      setRunResult(res);
    } catch (err: any) {
      setRunResult({ error: err?.message || 'Failed to run indicator' });
    } finally {
      setRunning(false);
    }
  };

  const title =
    mode === 'visualize'
      ? 'Visualize'
      : mode === 'country-analytics'
      ? 'Country Analytics'
      : 'Documents & Query Reference';

  const Icon =
    mode === 'visualize' ? BarChart3 : mode === 'country-analytics' ? Globe : FolderOpen;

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

  if (selectedIndicator) {
    const resultRows: any[] = Array.isArray(runResult)
      ? runResult
      : runResult?.rows || runResult?.data || runResult?.results || [];

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setSelectedIndicator(null);
            setRunResult(null);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-tg-blue hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Indicators
        </button>

        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4 space-y-1">
          <div className="text-sm font-semibold">
            {selectedIndicator.label || selectedIndicator.name || selectedIndicator.id}
          </div>
          <div className="text-xs text-tg-text-hint">
            Program: {selectedIndicator.program || '—'} · Chapter: {selectedIndicator.chapter || '—'}
          </div>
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
                <span className="font-medium truncate">
                  {row.label || row.name || row.siteName || row.province || `Row ${idx + 1}`}
                </span>
                <span className="font-semibold text-tg-blue shrink-0">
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
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Icon className="w-5 h-5 text-violet-500" />
          {title}
        </h2>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl border border-tg-border/15 text-xs flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-violet-500" />
        </div>
      ) : list.length > 0 ? (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
          {list.slice(0, 60).map((item: any, idx: number) => (
            <button
              key={item.id || idx}
              type="button"
              onClick={() => runIndicator(item)}
              className="w-full text-left px-4 py-3 text-xs flex items-center justify-between gap-3 hover:bg-tg-bg/60 transition-colors"
            >
              <div className="min-w-0">
                <div className="font-medium text-sm truncate">
                  {item.label || item.name || item.title || item.id || `Item ${idx + 1}`}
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
                  <span className="font-semibold text-violet-600 dark:text-violet-400 shrink-0">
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
