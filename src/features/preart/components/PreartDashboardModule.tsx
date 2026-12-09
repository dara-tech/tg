import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  ClipboardList,
  FlaskConical,
  FileSpreadsheet,
  HeartPulse,
  RefreshCw,
  ShieldAlert,
  Users,
  Baby,
  Globe,
  FolderOpen,
  Settings,
} from 'lucide-react';
import { reportingService, analyticsService } from '../services/preartServices';

export type PreartModuleId =
  | 'dashboard'
  | 'patient-360'
  | 'forms'
  | 'lab-app'
  | 'vcct'
  | 'pmtct-infant'
  | 'reports'
  | 'dqa'
  | 'visualize'
  | 'country-analytics'
  | 'documents'
  | 'admin';

interface Props {
  siteCode: string;
  onNavigateModule: (mod: PreartModuleId) => void;
}

export default function PreartDashboardModule({ siteCode, onNavigateModule }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [indicators, setIndicators] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [indRes, sumRes] = await Promise.allSettled([
        reportingService.getAllIndicators(siteCode ? { siteCode } : undefined),
        analyticsService.getSummary(siteCode ? { siteCode } : undefined),
      ]);

      if (indRes.status === 'fulfilled') {
        const list = Array.isArray(indRes.value)
          ? indRes.value
          : indRes.value?.indicators || indRes.value?.data || [];
        setIndicators(list);
      }
      if (sumRes.status === 'fulfilled') {
        setSummary(sumRes.value);
      }
      if (indRes.status === 'rejected' && sumRes.status === 'rejected') {
        setError(indRes.reason?.message || 'Failed to load dashboard data');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [siteCode]);

  const quickModules: { id: PreartModuleId; label: string; desc: string; icon: React.ReactNode; color: string }[] = [
    { id: 'patient-360', label: 'Patient 360', desc: 'Search & full patient history', icon: <Users className="w-5 h-5" />, color: 'from-blue-500 to-cyan-500' },
    { id: 'forms', label: 'Clinical Forms', desc: 'Intake & visit entry', icon: <ClipboardList className="w-5 h-5" />, color: 'from-emerald-500 to-teal-500' },
    { id: 'lab-app', label: 'Lab App', desc: 'VL, CD4 & lab results', icon: <FlaskConical className="w-5 h-5" />, color: 'from-purple-500 to-indigo-500' },
    { id: 'vcct', label: 'VCCT', desc: 'Counseling & testing', icon: <HeartPulse className="w-5 h-5" />, color: 'from-rose-500 to-pink-500' },
    { id: 'pmtct-infant', label: 'PMTCT Infant', desc: 'Mother & infant follow-up', icon: <Baby className="w-5 h-5" />, color: 'from-amber-500 to-orange-500' },
    { id: 'reports', label: 'Reports', desc: 'Indicators & PNTT/Infant', icon: <FileSpreadsheet className="w-5 h-5" />, color: 'from-sky-500 to-blue-600' },
    { id: 'dqa', label: 'DQA', desc: 'Data quality audit', icon: <ShieldAlert className="w-5 h-5" />, color: 'from-red-500 to-orange-600' },
    { id: 'visualize', label: 'Visualize', desc: 'Charts & custom queries', icon: <BarChart3 className="w-5 h-5" />, color: 'from-violet-500 to-purple-600' },
    { id: 'country-analytics', label: 'Country Analytics', desc: 'National & province ETL', icon: <Globe className="w-5 h-5" />, color: 'from-teal-500 to-emerald-600' },
    { id: 'documents', label: 'Documents', desc: 'Clinical & system docs', icon: <FolderOpen className="w-5 h-5" />, color: 'from-slate-500 to-zinc-600' },
    { id: 'admin', label: 'Admin', desc: 'Users, roles & sites', icon: <Settings className="w-5 h-5" />, color: 'from-zinc-600 to-neutral-700' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Activity className="w-5 h-5 text-tg-blue" />
            PreART Dashboard
          </h2>
          <p className="text-xs text-tg-text-hint">
            {siteCode ? `Site: ${siteCode}` : 'All Sites Overview'}
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl border border-tg-border/15 text-xs font-medium flex items-center gap-1.5 hover:bg-tg-bg disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Object.entries(summary)
            .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
            .slice(0, 4)
            .map(([k, v]) => (
              <div
                key={k}
                className="rounded-2xl border border-tg-border/15 bg-tg-surface p-3.5"
              >
                <div className="text-[11px] uppercase tracking-wider text-tg-text-hint truncate">{k}</div>
                <div className="text-xl font-bold mt-1">{String(v)}</div>
              </div>
            ))}
        </div>
      )}

      {indicators.length > 0 && (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Key Indicators ({indicators.length})</h3>
            <button
              type="button"
              onClick={() => onNavigateModule('reports')}
              className="text-xs text-tg-blue hover:underline"
            >
              View all →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {indicators.slice(0, 6).map((ind: any, idx: number) => (
              <div
                key={ind.id || ind.indicatorId || idx}
                className="rounded-xl border border-tg-border/10 bg-tg-bg/60 p-3"
              >
                <div className="text-xs font-medium line-clamp-1">
                  {ind.name || ind.title || ind.indicatorName || `Indicator ${idx + 1}`}
                </div>
                <div className="text-lg font-bold mt-1 text-tg-blue">
                  {ind.total ?? ind.value ?? ind.count ?? '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold">All Modules</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {quickModules.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onNavigateModule(m.id)}
              className="text-left rounded-2xl border border-tg-border/15 bg-tg-surface p-3.5 hover:border-tg-blue/40 transition-colors group"
            >
              <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${m.color} text-white flex items-center justify-center mb-2.5 shadow-sm`}>
                {m.icon}
              </div>
              <div className="text-sm font-semibold group-hover:text-tg-blue transition-colors">
                {m.label}
              </div>
              <div className="text-[11px] text-tg-text-hint mt-0.5 line-clamp-1">{m.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
