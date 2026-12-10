import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { reportingService } from '../services/preartServices';
import { PreartErrorNotice, ErrorText } from './PreartErrorNotice';
import {
  formatIndicatorLabel,
  formatIndicatorValue,
  splitIndicatorLabel,
  toIndicatorList,
} from './preartIndicators';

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
      setItems(toIndicatorList(res));
    } catch (err: any) {
      setError(err?.message || 'Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [siteCode, mode]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-tg-text-hint">
        <span className="truncate tabular-nums">
          {loading ? 'កំពុងផ្ទុក…' : `${items.length} ជួរ`}
        </span>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-tg-blue disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          ធ្វើឱ្យស្រស់
        </button>
      </div>

      {error && <PreartErrorNotice message={error} onRetry={load} />}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-[60px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-12 text-xs text-tg-text-hint">No report rows available.</div>
      ) : (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
          {items.map((item: any, idx: number) => {
            const label = formatIndicatorLabel(item, idx);
            const { code, title } = splitIndicatorLabel(label);
            const rawValue = formatIndicatorValue(item);
            const value = /^\d+$/.test(rawValue) ? Number(rawValue).toLocaleString('en-US') : rawValue;
            return (
              <div
                key={item.id ?? item.indicator_id ?? item.indicatorId ?? idx}
                className="flex items-start gap-3 px-4 py-3"
              >
                <div className="w-11 shrink-0 pt-0.5 text-right font-mono text-[11px] font-semibold text-tg-text-hint tabular-nums">
                  {code || '–'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] leading-[18px] text-tg-text line-clamp-2">{title}</div>
                  {item.description && (
                    <div className="text-[11px] text-tg-text-hint truncate">{item.description}</div>
                  )}
                  {item.error && (
                    <div className="mt-1">
                      <ErrorText message={String(item.error)} />
                    </div>
                  )}
                </div>
                <div
                  className={`shrink-0 pt-0.5 font-mono text-[13px] font-semibold tabular-nums ${
                    value === '—' ? 'text-tg-text-hint' : 'text-tg-text'
                  }`}
                >
                  {value}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
