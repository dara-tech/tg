import React, { useEffect, useState } from 'react';
import { BarChart3, Globe, FolderOpen, Loader2, RefreshCw } from 'lucide-react';
import { analyticsService, visualizeService } from '../services/preartServices';

interface Props {
  siteCode: string;
  mode: 'visualize' | 'country-analytics' | 'documents';
}

export default function PreartAnalyticsModule({ siteCode, mode }: Props) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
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

  const title =
    mode === 'visualize'
      ? 'Visualize'
      : mode === 'country-analytics'
      ? 'Country Analytics'
      : 'Documents & Query Reference';

  const Icon =
    mode === 'visualize' ? BarChart3 : mode === 'country-analytics' ? Globe : FolderOpen;

  const list = Array.isArray(data)
    ? data
    : data?.catalog || data?.queries || data?.data || data?.rows || [];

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
          className="px-3 py-1.5 rounded-xl border border-black/10 dark:border-white/10 text-xs flex items-center gap-1.5"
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
      ) : Array.isArray(list) && list.length > 0 ? (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
          {list.slice(0, 40).map((item: any, idx: number) => (
            <div key={idx} className="px-4 py-3 text-xs flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium text-sm truncate">
                  {item.name || item.title || item.label || item.indicator || `Item ${idx + 1}`}
                </div>
                {item.description && (
                  <div className="opacity-60 truncate">{item.description}</div>
                )}
              </div>
              {item.value !== undefined && (
                <span className="font-semibold text-violet-600 dark:text-violet-400">
                  {String(item.value)}
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 p-4 text-xs opacity-75 overflow-x-auto">
          <pre>{JSON.stringify(data, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
