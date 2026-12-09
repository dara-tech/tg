import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, Baby, ShieldAlert, Loader2, RefreshCw } from 'lucide-react';
import { reportingService } from '../services/preartServices';

interface Props {
  siteCode: string;
  mode: 'reports' | 'pmtct-infant' | 'dqa';
}

export default function PreartReportsModule({ siteCode, mode }: Props) {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      let res: any;
      if (mode === 'pmtct-infant') {
        res = await reportingService.getInfantReport({ siteCode });
      } else {
        res = await reportingService.getAllIndicators({ siteCode });
      }
      const list = Array.isArray(res) ? res : res?.indicators || res?.data || res?.rows || [];
      setItems(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [siteCode, mode]);

  const title =
    mode === 'pmtct-infant'
      ? 'PMTCT Infant Dashboard'
      : mode === 'dqa'
      ? 'Data Quality Audit (DQA)'
      : 'Reports & Indicators';

  const Icon =
    mode === 'pmtct-infant' ? Baby : mode === 'dqa' ? ShieldAlert : FileSpreadsheet;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Icon className="w-5 h-5 text-sky-500" />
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
          <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-12 text-xs opacity-60">No report rows available.</div>
      ) : (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
          {items.map((item: any, idx: number) => (
            <div key={item.id || item.indicatorId || idx} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-sm truncate">
                  {item.name || item.title || item.indicatorName || `Row ${idx + 1}`}
                </div>
                {item.description && (
                  <div className="opacity-60 truncate">{item.description}</div>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 font-semibold shrink-0">
                {item.total ?? item.value ?? item.count ?? '—'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
