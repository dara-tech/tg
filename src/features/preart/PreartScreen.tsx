import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, LogOut, Loader2 } from 'lucide-react';
import { PreartAuthProvider, usePreartAuth } from './contexts/PreartAuthContext';
import { siteService, SiteInfo } from './services/preartServices';
import PreartLoginView from './components/PreartLoginView';
import PreartDashboardModule, { PreartModuleId } from './components/PreartDashboardModule';
import PreartPatient360Module from './components/PreartPatient360Module';
import PreartClinicalFormsModule from './components/PreartClinicalFormsModule';
import PreartLabModule from './components/PreartLabModule';
import PreartVcctModule from './components/PreartVcctModule';
import PreartReportsModule from './components/PreartReportsModule';
import PreartAnalyticsModule from './components/PreartAnalyticsModule';
import PreartAdminModule from './components/PreartAdminModule';

const MODULES: { id: PreartModuleId; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'patient-360', label: 'Patient 360' },
  { id: 'forms', label: 'Clinical Forms' },
  { id: 'lab-app', label: 'Lab App' },
  { id: 'vcct', label: 'VCCT' },
  { id: 'pmtct-infant', label: 'PMTCT Infant' },
  { id: 'reports', label: 'Reports' },
  { id: 'dqa', label: 'DQA' },
  { id: 'visualize', label: 'Visualize' },
  { id: 'country-analytics', label: 'Country Analytics' },
  { id: 'documents', label: 'Documents' },
  { id: 'admin', label: 'Admin' },
];

function PreartShell() {
  const navigate = useNavigate();
  const { user, loading, logout } = usePreartAuth();
  const [activeModule, setActiveModule] = useState<PreartModuleId>('dashboard');
  const [sites, setSites] = useState<SiteInfo[]>([]);
  const [siteCode, setSiteCode] = useState<string>('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    siteService
      .getAllSites()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res) ? res : res?.sites || [];
        setSites(list);
        if (!siteCode && list.length > 0) {
          setSiteCode(user.siteCode || list[0].siteCode || '');
        }
      })
      .catch(() => {
        if (!cancelled && user.siteCode) setSiteCode(user.siteCode);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="h-full min-h-0 overflow-y-auto flex items-center justify-center bg-tg-bg text-tg-text">
        <Loader2 className="w-7 h-7 animate-spin text-tg-blue" />
      </div>
    );
  }

  if (!user) {
    return <PreartLoginView />;
  }

  return (
    <div className="flex flex-col h-full w-full bg-tg-bg text-tg-text overflow-hidden">
      <header className="shrink-0 z-20 pt-[env(safe-area-inset-top)] border-b border-tg-border/15 bg-tg-surface/90 backdrop-blur">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() =>
                activeModule === 'dashboard' ? navigate('/tools') : setActiveModule('dashboard')
              }
              className="p-1.5 -ml-1 rounded-full hover:bg-tg-bg transition-colors shrink-0"
              aria-label={activeModule === 'dashboard' ? 'Back to Tools' : 'Back to Dashboard'}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold truncate">
                {activeModule === 'dashboard'
                  ? 'PreART'
                  : MODULES.find((m) => m.id === activeModule)?.label || 'PreART'}
              </h1>
              <p className="text-[11px] text-tg-text-hint truncate">
                {user.fullName || user.username}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {sites.length > 0 && (
              <select
                value={siteCode}
                onChange={(e) => setSiteCode(e.target.value)}
                className="max-w-[125px] px-2.5 py-1.5 rounded-xl border border-tg-border/15 bg-tg-bg text-xs"
                aria-label="Select Site"
              >
                <option value="">All Sites</option>
                {sites.map((s) => (
                  <option key={s.siteCode} value={s.siteCode}>
                    {s.siteCode} {s.siteName || s.name ? `- ${s.siteName || s.name}` : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-xl border border-tg-border/15 hover:bg-red-500/10 hover:text-red-500 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(env(safe-area-inset-bottom),16px)]">
        <div className="max-w-3xl w-full mx-auto">
        {activeModule === 'dashboard' && (
          <PreartDashboardModule siteCode={siteCode} onNavigateModule={setActiveModule} />
        )}
        {activeModule === 'patient-360' && <PreartPatient360Module siteCode={siteCode} />}
        {activeModule === 'forms' && <PreartClinicalFormsModule siteCode={siteCode} />}
        {activeModule === 'lab-app' && <PreartLabModule siteCode={siteCode} />}
        {activeModule === 'vcct' && <PreartVcctModule siteCode={siteCode} />}
        {(activeModule === 'reports' || activeModule === 'pmtct-infant' || activeModule === 'dqa') && (
          <PreartReportsModule siteCode={siteCode} mode={activeModule} />
        )}
        {(activeModule === 'visualize' || activeModule === 'country-analytics' || activeModule === 'documents') && (
          <PreartAnalyticsModule siteCode={siteCode} mode={activeModule} />
        )}
        {activeModule === 'admin' && <PreartAdminModule />}
        </div>
      </main>
    </div>
  );
}

export default function PreartScreen() {
  return (
    <PreartAuthProvider>
      <PreartShell />
    </PreartAuthProvider>
  );
}
