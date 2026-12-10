import React, { useEffect, useState } from 'react';
import { Users, RefreshCw } from 'lucide-react';
import { adminService } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';

export default function PreartAdminModule() {
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, usersRes] = await Promise.allSettled([
        adminService.getStats(),
        adminService.listUsers({ limit: 50 }),
      ]);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
      if (usersRes.status === 'fulfilled') {
        const list = Array.isArray(usersRes.value)
          ? usersRes.value
          : usersRes.value?.users || usersRes.value?.data || [];
        setUsers(list);
      }
      if (statsRes.status === 'rejected' && usersRes.status === 'rejected') {
        setError(statsRes.reason?.message || 'Admin access required or failed to load');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-tg-text-hint">
        <span className="truncate tabular-nums">
          {loading ? 'កំពុងផ្ទុក…' : `${users.length} អ្នកប្រើប្រាស់`}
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
      ) : (
        <>
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(stats)
                .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
                .slice(0, 4)
                .map(([k, v]) => (
                  <div key={k} className="rounded-2xl border border-tg-border/15 bg-tg-surface p-3.5">
                    <div className="text-[11px] uppercase text-tg-text-hint truncate">{k}</div>
                    <div className="text-xl font-bold mt-1">{String(v)}</div>
                  </div>
                ))}
            </div>
          )}

          <div className="rounded-2xl border border-tg-border/15 bg-tg-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-tg-border/10 flex items-center gap-2 text-sm font-semibold">
              <Users className="w-4 h-4 opacity-70" />
              Users ({users.length})
            </div>
            {users.length === 0 ? (
              <div className="p-4 text-xs text-tg-text-hint">No users loaded.</div>
            ) : (
              <div className="divide-y divide-tg-border/10">
                {users.map((u: any, idx: number) => (
                  <div key={u.id || idx} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-sm">{u.username || u.fullName || `User ${idx + 1}`}</div>
                      <div className="text-tg-text-hint">{u.role || (Array.isArray(u.roles) ? u.roles.join(', ') : 'User')}</div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] ${u.active !== false ? 'bg-emerald-500/10 text-emerald-600' : 'bg-zinc-500/10 text-zinc-500'}`}>
                      {u.active !== false ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
