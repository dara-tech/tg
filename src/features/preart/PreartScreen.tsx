import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronDown, Loader2, Search, Settings, X } from 'lucide-react';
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
  const [siteCode, setSiteCode] = useState<string>(() => user?.siteCode || '');
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [period, setPeriod] = useState<PreartPeriod>({
    type: 'quarter',
    year: 2026,
    values: ['Q3 2026'],
  });
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [patientSearchOpen, setPatientSearchOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [enabledModules, setEnabledModules] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('preart_enabled_modules');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const isModuleEnabled = (id: PreartModuleId) => enabledModules[id] !== false;
  const toggleModuleEnabled = (id: PreartModuleId) => {
    setEnabledModules((prev) => {
      const next = { ...prev, [id]: prev[id] === false };
      localStorage.setItem('preart_enabled_modules', JSON.stringify(next));
      return next;
    });
  };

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
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center shadow-xs hover:opacity-80 transition-opacity shrink-0"
            aria-label="Module Settings"
          >
            <Settings className="w-4 h-4 text-tg-text-hint" />
          </button>
        ) : activeModule === 'patient-360' ? (
          <button
            type="button"
            onClick={() => setPatientSearchOpen((v) => !v)}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shadow-xs transition-colors shrink-0 ${
              patientSearchOpen
                ? 'bg-tg-blue text-white border-tg-blue'
                : 'bg-tg-surface border-tg-border/15 hover:opacity-80'
            }`}
            aria-label="Search Patients"
          >
            <Search className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-9 h-9 shrink-0" />
        )}
      </header>

      <div className="shrink-0 px-4 pb-2.5 grid grid-cols-2 gap-2 bg-tg-bg w-full">
          <button
            type="button"
            onClick={() => setSiteModalOpen(true)}
            className="w-full inline-flex items-center justify-between gap-1.5 px-3.5 py-2 rounded-full bg-tg-surface border border-tg-border/15 text-xs font-semibold shadow-xs hover:border-tg-blue/40 transition-colors truncate"
            aria-label="Select Site"
          >
            <span className="truncate">{siteCode || 'Cambodia'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => setPeriodModalOpen(true)}
            className="w-full inline-flex items-center justify-between gap-1.5 px-3.5 py-2 rounded-full bg-tg-surface border border-tg-border/15 text-xs font-semibold shadow-xs hover:border-tg-blue/40 transition-colors truncate"
            aria-label="Select Period"
          >
            <span className="truncate">
              {period.values[0] || String(period.year)}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
          </button>
        </div>

      <main
        className="flex-1 min-h-0 overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-0"
      >
        <div className="max-w-3xl w-full mx-auto">
        {activeModule === 'dashboard' && (
          <PreartDashboardModule
            siteCode={siteCode}
            period={period}
            onNavigateModule={setActiveModule}
            enabledModules={enabledModules}
          />
        )}
        {activeModule === 'patient-360' && (
          <PreartPatient360Module siteCode={siteCode} searchOpen={patientSearchOpen} />
        )}
        {activeModule === 'forms' && <PreartClinicalFormsModule siteCode={siteCode} />}
        {activeModule === 'lab-app' && <PreartLabModule siteCode={siteCode} />}
        {activeModule === 'vcct' && <PreartVcctModule siteCode={siteCode} />}
        {(activeModule === 'reports' || activeModule === 'pmtct-infant' || activeModule === 'dqa') && (
          <PreartReportsModule siteCode={siteCode} mode={activeModule} />
        )}
        {(activeModule === 'visualize' || activeModule === 'country-analytics' || activeModule === 'documents') && (
          <PreartAnalyticsModule siteCode={siteCode} period={period} mode={activeModule} />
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

      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[80vh] bg-tg-surface border-t sm:border border-tg-border/15 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-tg-border/15">
              <div>
                <h2 className="text-base font-semibold">Module Settings</h2>
                <p className="text-xs text-tg-text-hint">Enable or disable modules on home screen</p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-tg-bg"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-tg-border/10">
              {MODULES.filter((m) => m.id !== 'dashboard').map((m) => {
                const active = isModuleEnabled(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleModuleEnabled(m.id)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-tg-bg/60 transition-colors"
                  >
                    <span className="text-sm font-medium">{m.label}</span>
                    <span
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                        active ? 'bg-tg-blue justify-end' : 'bg-tg-border/30 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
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
