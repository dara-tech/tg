import React, { useEffect, useState } from 'react';
import { FlaskConical, Loader2, RefreshCw } from 'lucide-react';
import { labService } from '../services/preartServices';

interface Props {
  siteCode: string;
}

export default function PreartLabModule({ siteCode }: Props) {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await labService.getTestResults({ siteCode, limit: 50 });
      const list = Array.isArray(res) ? res : res?.results || res?.data || [];
      setResults(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load lab results');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [siteCode]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-purple-500" />
          Lab App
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
          <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
        </div>
      ) : results.length === 0 ? (
        <div className="text-center py-12 text-xs opacity-60">No lab test results found.</div>
      ) : (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
          {results.map((r: any, i: number) => (
            <div key={i} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-sm">{r.clinicId || r.ClinicID || r.patientId || '—'}</div>
                <div className="opacity-60">{r.testType || r.TestType || 'Lab Test'} · {r.testDate || r.DaTest || ''}</div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 font-medium">
                {r.result ?? r.Result ?? r.value ?? '—'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
