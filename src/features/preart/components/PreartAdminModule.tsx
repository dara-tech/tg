import React, { useEffect, useState } from 'react';
import { Settings, Users, Loader2, RefreshCw } from 'lucide-react';
import { adminService } from '../services/preartServices';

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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Settings className="w-5 h-5 text-zinc-500" />
          Admin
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
          <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
        </div>
      ) : (
        <>
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(stats)
                .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
                .slice(0, 4)
                .map(([k, v]) => (
                  <div key={k} className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 p-3.5">
                    <div className="text-[11px] uppercase opacity-55 truncate">{k}</div>
                    <div className="text-xl font-bold mt-1">{String(v)}</div>
                  </div>
                ))}
            </div>
          )}

          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-black/5 dark:border-white/5 flex items-center gap-2 text-sm font-semibold">
              <Users className="w-4 h-4 opacity-70" />
              Users ({users.length})
            </div>
            {users.length === 0 ? (
              <div className="p-4 text-xs opacity-60">No users loaded.</div>
            ) : (
              <div className="divide-y divide-black/5 dark:divide-white/5">
                {users.map((u: any, idx: number) => (
                  <div key={u.id || idx} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-sm">{u.username || u.fullName || `User ${idx + 1}`}</div>
                      <div className="opacity-60">{u.role || (Array.isArray(u.roles) ? u.roles.join(', ') : 'User')}</div>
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
