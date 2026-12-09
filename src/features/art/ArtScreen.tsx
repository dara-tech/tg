'use client';

import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  MapPin,
  Calendar,
  Settings,
  X,
  Check,
  Search,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import nchadsContacts from '@/features/nchads/nchadsContacts.json';
import { toast } from '@/components/ui/Toast';

interface DqaCheckItem {
  id: string;
  title: string;
  category: string;
  passed: number;
  issues: number;
}

const API_URL_KEY = 'tg_dqa_api_url_v1';
const API_TOKEN_KEY = 'tg_dqa_api_token_v1';
const DEFAULT_API_URL = 'https://alien-relying-sbjct-selections.trycloudflare.com';

const PERIOD_OPTIONS = [
  'All Periods',
  'This Month',
  'Last 3 Months',
  'This Quarter',
  'This Year',
];

const DEMO_CHECKS: DqaCheckItem[] = [
  { id: 'art-sync', title: 'ART Main Sync & Active Status', category: 'ART', passed: 94, issues: 6 },
  { id: 'vl-missing', title: 'Viral Load Tested Results', category: 'VL', passed: 88, issues: 12 },
  { id: 'mpi-idpoor', title: 'MPI & ID Poor Verification', category: 'MPI', passed: 91, issues: 9 },
  { id: 'vcct-pntt', title: 'VCCT & PNTT Linkage', category: 'VCCT', passed: 96, issues: 4 },
  { id: 'tpt-cohort', title: 'TPT Active Cohort Completeness', category: 'TPT', passed: 85, issues: 15 },
];

export default function ArtScreen() {
  const navigate = useNavigate();

  const [siteCode, setSiteCode] = useState<string>('ALL');
  const [period, setPeriod] = useState<string>('All Periods');
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [siteSearch, setSiteSearch] = useState('');

  const [apiUrl, setApiUrl] = useState(() => localStorage.getItem(API_URL_KEY) || DEFAULT_API_URL);
  const [apiToken, setApiToken] = useState(() => localStorage.getItem(API_TOKEN_KEY) || '');
  const [demoMode, setDemoMode] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [checks, setChecks] = useState<DqaCheckItem[]>(DEMO_CHECKS);
  const [loading, setLoading] = useState(false);
  const [selectedCheck, setSelectedCheck] = useState<DqaCheckItem | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'active_linelist' | 'linelist' | 'dqa'>('dashboard');
  const [patientQuery, setPatientQuery] = useState('');
  const [patients, setPatients] = useState<Array<{ clinicId?: string; sex?: string; age?: number; status?: string }>>([]);

  const sites = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of nchadsContacts as Array<{ siteCode?: string; province?: string }>) {
      if (c.siteCode && !map.has(c.siteCode)) {
        map.set(c.siteCode, c.province || '');
      }
    }
    return Array.from(map.entries())
      .map(([code, province]) => ({ code, province }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, []);

  const fetchDqaSummary = async () => {
    if (siteCode === 'ALL') {
      setChecks(DEMO_CHECKS);
      return;
    }
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (apiToken) headers.Authorization = `Bearer ${apiToken}`;
      const res = await fetch(`${apiUrl.replace(/\/$/, '')}/apiv1/dqa/summary?siteCode=${encodeURIComponent(siteCode)}`, {
        headers,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        data?: Array<{ scriptId?: string; name?: string; category?: string; count?: number; issues?: number }>;
      };
      if (Array.isArray(json.data) && json.data.length > 0) {
        setChecks(
          json.data.map((d, idx) => ({
            id: d.scriptId || `chk_${idx}`,
            title: d.name || d.scriptId || `Check #${idx + 1}`,
            category: d.category || 'DQA',
            passed: Math.max(0, 100 - (Number(d.issues ?? d.count) || 0)),
            issues: Number(d.issues ?? d.count) || 0,
          }))
        );
      }
    } catch {
      toast('Using offline DQA preview (connect backend in Settings)', 'info');
      setChecks(DEMO_CHECKS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDqaSummary();
  }, [siteCode, period]);

  const totalIssues = useMemo(() => checks.reduce((s, c) => s + c.issues, 0), [checks]);
  const avgScore = useMemo(() => {
    if (!checks.length) return 0;
    const sum = checks.reduce((s, c) => s + (c.passed / Math.max(1, c.passed + c.issues)) * 100, 0);
    return Math.round(sum / checks.length);
  }, [checks]);

  if (!apiToken && !demoMode) {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
        <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform md:hidden"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
          <h1 className="text-[17px] font-bold text-center">ART Login</h1>
          <div />
        </div>

        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-tg-surface border border-tg-border/15 p-5 space-y-3.5 shadow-sm">
            <div className="space-y-1 text-center">
              <h2 className="text-base font-bold">Sign in to ART</h2>
              <p className="text-xs text-tg-text-secondary">
                Connect to your ART backend server
              </p>
            </div>
            <input
              type="text"
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              placeholder="Username"
              className="w-full px-3.5 py-2.5 rounded-xl bg-tg-bg border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
            />
            <input
              type="password"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              placeholder="Password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-tg-bg border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
            />
            <button
              type="button"
              disabled={loggingIn || !loginUser.trim() || !loginPass.trim()}
              onClick={async () => {
                setLoggingIn(true);
                try {
                  const res = await fetch(`${apiUrl.replace(/\/$/, '')}/apiv1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
                  });
                  const data = (await res.json()) as { success?: boolean; token?: string; error?: string };
                  if (!res.ok || !data.token) throw new Error(data.error || 'Login failed');
                  setApiToken(data.token);
                  localStorage.setItem(API_URL_KEY, apiUrl.trim());
                  localStorage.setItem(API_TOKEN_KEY, data.token);
                  void fetchDqaSummary();
                  toast('Signed in to ART!', 'success');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Login failed', 'error');
                } finally {
                  setLoggingIn(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold disabled:opacity-50"
            >
              {loggingIn ? 'Signing in...' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setDemoMode(true)}
              className="w-full py-2 rounded-xl bg-tg-bg border border-tg-border/15 text-xs font-medium text-tg-text-secondary hover:text-tg-text"
            >
              Continue in Demo Mode
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform md:hidden"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        <h1 className="text-[17px] font-bold text-center truncate">ART</h1>

        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => void fetchDqaSummary()}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="API Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setSiteSearch('');
              setSiteModalOpen(true);
            }}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-left"
          >
            <MapPin className="w-4 h-4 text-tg-blue shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] text-tg-text-hint">Site</p>
              <p className="text-xs font-semibold truncate">
                {siteCode === 'ALL' ? 'Country (All)' : siteCode}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPeriodModalOpen(true)}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-left"
          >
            <Calendar className="w-4 h-4 text-tg-blue shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] text-tg-text-hint">Period</p>
              <p className="text-xs font-semibold truncate">{period}</p>
            </div>
          </button>
        </div>

        <div className="flex bg-tg-surface rounded-xl p-1 border border-tg-border/15">
          {([
            { id: 'dashboard', label: 'Dashboard' },
            { id: 'active_linelist', label: 'Active List' },
            { id: 'linelist', label: 'Line List' },
            { id: 'dqa', label: 'DQA' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                activeTab === tab.id ? 'bg-tg-blue text-white' : 'text-tg-text-secondary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(activeTab === 'active_linelist' || activeTab === 'linelist') && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={patientQuery}
                onChange={(e) => setPatientQuery(e.target.value)}
                placeholder="Search Clinic ID or name..."
                className="flex-1 px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const headers: Record<string, string> = {};
                    if (apiToken) headers.Authorization = `Bearer ${apiToken}`;
                    const res = await fetch(
                      `${apiUrl.replace(/\/$/, '')}/apiv1/patient-360/search?q=${encodeURIComponent(patientQuery)}`,
                      { headers }
                    );
                    const json = (await res.json()) as { data?: Array<{ clinicId?: string; sex?: string; age?: number; status?: string }> };
                    setPatients(Array.isArray(json.data) ? json.data : []);
                  } catch {
                    toast('Connect backend in Settings to search patients', 'info');
                  }
                }}
                className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold"
              >
                Search
              </button>
            </div>
            {patients.length === 0 ? (
              <p className="text-xs text-tg-text-hint text-center py-6">Search Patient 360 by Clinic ID.</p>
            ) : (
              <div className="space-y-2">
                {patients.map((pt, i) => (
                  <div key={i} className="p-3 rounded-xl bg-tg-surface border border-tg-border/15 flex items-center justify-between text-xs">
                    <span className="font-bold">{pt.clinicId || `Patient #${i + 1}`}</span>
                    <span className="text-tg-text-secondary">{pt.sex || ''} {pt.age ? `· ${pt.age}y` : ''} {pt.status ? `· ${pt.status}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
                Active ART &amp; TPT Cohort
              </h2>
              <span className="text-[10px] text-tg-blue font-semibold">Live / Demo</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-tg-bg/70 border border-tg-border/10">
                <p className="text-[10px] text-tg-text-hint">Active ART</p>
                <p className="text-sm font-bold text-tg-text">1,248</p>
              </div>
              <div className="p-2.5 rounded-xl bg-tg-bg/70 border border-tg-border/10">
                <p className="text-[10px] text-tg-text-hint">TPT Started</p>
                <p className="text-sm font-bold text-emerald-500">982</p>
              </div>
              <div className="p-2.5 rounded-xl bg-tg-bg/70 border border-tg-border/10">
                <p className="text-[10px] text-tg-text-hint">VL Tested</p>
                <p className="text-sm font-bold text-tg-blue">91%</p>
              </div>
            </div>
          </div>
        )}

        {(activeTab === 'dashboard' || activeTab === 'dqa') && (
        <>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Data Quality</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-2xl font-bold text-tg-text">{avgScore}%</p>
            <p className="text-[10px] text-tg-text-hint">Overall completeness</p>
          </div>

          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-tg-text-secondary">
              <span className="text-[11px] font-medium">Open Issues</span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-bold text-amber-500">{totalIssues}</p>
            <p className="text-[10px] text-tg-text-hint">Across {checks.length} checks</p>
          </div>
        </div>

        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
              DQA Category Breakdown
            </h2>
            <span className="text-[10px] text-tg-text-hint">Pass % vs Issues</span>
          </div>
          <div className="space-y-2.5">
            {checks.map((c) => {
              const total = Math.max(1, c.passed + c.issues);
              const passPct = Math.round((c.passed / total) * 100);
              if (!apiToken && !demoMode) {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
        <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform md:hidden"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
          <h1 className="text-[17px] font-bold text-center">ART Login</h1>
          <div />
        </div>

        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-tg-surface border border-tg-border/15 p-5 space-y-3.5 shadow-sm">
            <div className="space-y-1 text-center">
              <h2 className="text-base font-bold">Sign in to ART</h2>
              <p className="text-xs text-tg-text-secondary">
                Connect to your ART backend server
              </p>
            </div>
            <input
              type="text"
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              placeholder="Username"
              className="w-full px-3.5 py-2.5 rounded-xl bg-tg-bg border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
            />
            <input
              type="password"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              placeholder="Password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-tg-bg border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
            />
            <button
              type="button"
              disabled={loggingIn || !loginUser.trim() || !loginPass.trim()}
              onClick={async () => {
                setLoggingIn(true);
                try {
                  const res = await fetch(`${apiUrl.replace(/\/$/, '')}/apiv1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
                  });
                  const data = (await res.json()) as { success?: boolean; token?: string; error?: string };
                  if (!res.ok || !data.token) throw new Error(data.error || 'Login failed');
                  setApiToken(data.token);
                  localStorage.setItem(API_URL_KEY, apiUrl.trim());
                  localStorage.setItem(API_TOKEN_KEY, data.token);
                  void fetchDqaSummary();
                  toast('Signed in to ART!', 'success');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Login failed', 'error');
                } finally {
                  setLoggingIn(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold disabled:opacity-50"
            >
              {loggingIn ? 'Signing in...' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setDemoMode(true)}
              className="w-full py-2 rounded-xl bg-tg-bg border border-tg-border/15 text-xs font-medium text-tg-text-secondary hover:text-tg-text"
            >
              Continue in Demo Mode
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
                <div key={c.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-tg-text">{c.category}</span>
                    <span className="text-tg-text-secondary">
                      {passPct}% · <span className="text-amber-500">{c.issues} issues</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-tg-bg overflow-hidden flex">
                    <div
                      className="h-full bg-tg-blue transition-all"
                      style={{ width: `${passPct}%` }}
                    />
                    <div
                      className="h-full bg-amber-500/80 transition-all"
                      style={{ width: `${100 - passPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
            DQA Checks ({checks.length})
          </h2>
          <div className="space-y-2">
            {checks.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCheck(c)}
                className="w-full rounded-2xl bg-tg-surface border border-tg-border/15 p-3 flex items-center justify-between gap-2 text-left hover:border-tg-blue/40 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-tg-text truncate">{c.title}</p>
                  <p className="text-[11px] text-tg-text-secondary">{c.category}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-500 text-[11px] font-bold shrink-0">
                  {c.issues} issues
                </span>
              </button>
            ))}
          </div>
        </div>
        </>
        )}
      </div>

      {siteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Select Site</h2>
              <button type="button" onClick={() => setSiteModalOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={siteSearch}
                onChange={(e) => setSiteSearch(e.target.value)}
                placeholder="Search site code or province..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setSiteCode('ALL');
                  setSiteModalOpen(false);
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-left"
              >
                <span className="text-xs font-semibold">Country (All)</span>
                {siteCode === 'ALL' && <Check className="w-4 h-4 text-tg-blue" />}
              </button>
              {sites
                .filter(
                  (s) =>
                    s.code.toLowerCase().includes(siteSearch.trim().toLowerCase()) ||
                    s.province.toLowerCase().includes(siteSearch.trim().toLowerCase())
                )
                .map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => {
                      setSiteCode(s.code);
                      setSiteModalOpen(false);
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{s.code}</p>
                      <p className="text-[10px] text-tg-text-hint truncate">{s.province}</p>
                    </div>
                    {siteCode === s.code && <Check className="w-4 h-4 text-tg-blue shrink-0" />}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {periodModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-2 shadow-xl">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-sm font-bold">Select Period</h2>
              <button type="button" onClick={() => setPeriodModalOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setPeriod(opt);
                  setPeriodModalOpen(false);
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-left"
              >
                <span className="text-xs font-medium">{opt}</span>
                {period === opt && <Check className="w-4 h-4 text-tg-blue" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {configOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">ART Backend Connection</h2>
              <button type="button" onClick={() => setConfigOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            <input
              type="text"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="API Base URL"
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="Username"
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
              <input
                type="password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="Password"
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={loggingIn || !loginUser.trim() || !loginPass.trim()}
              onClick={async () => {
                setLoggingIn(true);
                try {
                  const res = await fetch(`${apiUrl.replace(/\/$/, '')}/apiv1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
                  });
                  const data = (await res.json()) as { success?: boolean; token?: string; error?: string };
                  if (!res.ok || !data.token) throw new Error(data.error || 'Login failed');
                  setApiToken(data.token);
                  localStorage.setItem(API_URL_KEY, apiUrl.trim());
                  localStorage.setItem(API_TOKEN_KEY, data.token);
                  setConfigOpen(false);
                  void fetchDqaSummary();
                  toast('Signed in to ART Backend!', 'success');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Login failed', 'error');
                } finally {
                  setLoggingIn(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold disabled:opacity-50"
            >
              {loggingIn ? 'Signing in...' : 'Sign In & Connect'}
            </button>
            <input
              type="password"
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              placeholder="Or paste Bearer Token"
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                localStorage.setItem(API_URL_KEY, apiUrl.trim());
                localStorage.setItem(API_TOKEN_KEY, apiToken.trim());
                setConfigOpen(false);
                void fetchDqaSummary();
                toast('Saved backend settings', 'success');
              }}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold"
            >
              Save & Refresh
            </button>
          </div>
        </div>
      )}

      {selectedCheck && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold truncate">{selectedCheck.title}</h2>
              <button type="button" onClick={() => setSelectedCheck(null)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-tg-surface">
                <p className="text-tg-text-hint text-[10px]">Passed</p>
                <p className="text-lg font-bold text-emerald-500">{selectedCheck.passed}</p>
              </div>
              <div className="p-3 rounded-xl bg-tg-surface">
                <p className="text-tg-text-hint text-[10px]">Issues</p>
                <p className="text-lg font-bold text-amber-500">{selectedCheck.issues}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
