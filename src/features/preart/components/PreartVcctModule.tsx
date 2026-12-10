import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { vcctService } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';

interface Props {
  siteCode: string;
}

export default function PreartVcctModule({ siteCode }: Props) {
  const [loading, setLoading] = useState(false);
  const [patients, setPatients] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await vcctService.getPatients({ siteCode, limit: 50 });
      const list = Array.isArray(res) ? res : res?.patients || res?.data || [];
      setPatients(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load VCCT patients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [siteCode]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-tg-text-hint">
        <span className="truncate tabular-nums">
          {loading ? 'កំពុងផ្ទុក…' : `${patients.length} កំណត់ត្រា`}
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
      ) : patients.length === 0 ? (
        <div className="text-center py-12 text-xs text-tg-text-hint">No VCCT records found.</div>
      ) : (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
          {patients.map((p: any, i: number) => (
            <div key={i} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-sm">{p.vcctId || p.clientCode || p.id || `Client ${i + 1}`}</div>
                <div className="text-tg-text-hint">{p.sex || '—'} · Age {p.age ?? '—'} · {p.testDate || ''}</div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-tg-blue/10 text-tg-blue font-medium">
                {p.result || p.hivResult || p.status || 'Recorded'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
