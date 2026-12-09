import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronDown, Loader2, RefreshCw } from 'lucide-react';
import { PreartAuthProvider, usePreartAuth } from './contexts/PreartAuthContext';
import { siteService, SiteInfo } from './services/preartServices';
import PreartLoginView from './components/PreartLoginView';
import PreartSitePickerModal from './components/PreartSitePickerModal';
import PreartPeriodPickerModal, { PreartPeriod } from './components/PreartPeriodPickerModal';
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
  const { user, loading } = usePreartAuth();
  const [activeModule, setActiveModule] = useState<PreartModuleId>('dashboard');
  const [sites, setSites] = useState<SiteInfo[]>([]);
  const [siteCode, setSiteCode] = useState<string>('');
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [period, setPeriod] = useState<PreartPeriod>({
    type: 'quarter',
    year: 2026,
    values: ['Q4 2026'],
  });
  const [periodModalOpen, setPeriodModalOpen] = useState(false);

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
      <header className="shrink-0 z-20 pt-[max(env(safe-area-inset-top),8px)] px-4 py-2.5 flex items-center justify-between gap-2 bg-tg-bg">
        <button
          type="button"
          onClick={() =>
            activeModule === 'dashboard' ? navigate('/tools') : setActiveModule('dashboard')
          }
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center shadow-xs hover:opacity-80 transition-opacity shrink-0"
          aria-label={activeModule === 'dashboard' ? 'Back to Tools' : 'Back to Dashboard'}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {activeModule === 'dashboard' ? (
          <h1 className="text-[15px] font-semibold truncate">PreART</h1>
        ) : (
          <h1 className="text-[15px] font-semibold truncate">
            {MODULES.find((m) => m.id === activeModule)?.label || 'PreART'}
          </h1>
        )}

        {activeModule === 'dashboard' ? (
          <div className="w-9 h-9 shrink-0" />
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPeriodModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/15 text-xs font-semibold shadow-xs hover:border-tg-blue/40 transition-colors max-w-[110px] truncate"
              aria-label="Select Period"
            >
              <span className="truncate">
                {period.values[0] || String(period.year)}
              </span>
              <ChevronDown className="w-3 h-3 text-tg-text-hint shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => setSiteModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/15 text-xs font-semibold shadow-xs hover:border-tg-blue/40 transition-colors max-w-[110px] truncate"
              aria-label="Select Site"
            >
              <span className="truncate">{siteCode || 'Cambodia'}</span>
              <ChevronDown className="w-3 h-3 text-tg-text-hint shrink-0" />
            </button>
          </div>
        )}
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

      <PreartSitePickerModal
        open={siteModalOpen}
        sites={sites}
        selectedSiteCode={siteCode}
        onClose={() => setSiteModalOpen(false)}
        onApply={(code) => setSiteCode(code)}
      />
      <PreartPeriodPickerModal
        open={periodModalOpen}
        period={period}
        onClose={() => setPeriodModalOpen(false)}
        onApply={(p) => setPeriod(p)}
      />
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
