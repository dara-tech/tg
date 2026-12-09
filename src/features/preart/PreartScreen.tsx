import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronDown, Loader2, RefreshCw, X, Check } from 'lucide-react';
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
  const { user, loading } = usePreartAuth();
  const [activeModule, setActiveModule] = useState<PreartModuleId>('dashboard');
  const [sites, setSites] = useState<SiteInfo[]>([]);
  const [siteCode, setSiteCode] = useState<string>('');
  const [siteModalOpen, setSiteModalOpen] = useState(false);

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
          <button
            type="button"
            onClick={() => setSiteModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/15 text-xs font-semibold shadow-xs hover:border-tg-blue/40 transition-colors max-w-[180px] truncate"
          >
            <span className="truncate">{siteCode || 'Cambodia'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
          </button>
        ) : (
          <h1 className="text-[15px] font-semibold truncate">
            {MODULES.find((m) => m.id === activeModule)?.label || 'PreART'}
          </h1>
        )}

        <button
          type="button"
          onClick={() => setSiteModalOpen(true)}
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center shadow-xs hover:opacity-80 transition-opacity shrink-0"
          aria-label="Select Site"
        >
          <RefreshCw className="w-4 h-4 text-tg-text-hint" />
        </button>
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

      {siteModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setSiteModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[75vh] bg-tg-surface border-t sm:border border-tg-border/15 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-tg-border/15">
              <h2 className="text-sm font-semibold">Select Site</h2>
              <button
                type="button"
                onClick={() => setSiteModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-tg-bg"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-tg-border/10">
              <button
                type="button"
                onClick={() => {
                  setSiteCode('');
                  setSiteModalOpen(false);
                }}
                className="w-full px-4 py-3 text-left text-sm flex items-center justify-between hover:bg-tg-bg/60"
              >
                <span>Cambodia</span>
                {siteCode === '' && <Check className="w-4 h-4 text-tg-blue" />}
              </button>
              {sites.map((s) => (
                <button
                  key={s.siteCode}
                  type="button"
                  onClick={() => {
                    setSiteCode(s.siteCode);
                    setSiteModalOpen(false);
                  }}
                  className="w-full px-4 py-3 text-left text-sm flex items-center justify-between hover:bg-tg-bg/60"
                >
                  <div>
                    <div className="font-medium">{s.siteName || s.name || s.siteCode}</div>
                    <div className="text-xs text-tg-text-hint">
                      {s.siteCode}
                      {s.province ? ` · ${s.province}` : ''}
                    </div>
                  </div>
                  {siteCode === s.siteCode && <Check className="w-4 h-4 text-tg-blue shrink-0" />}
                </button>
              ))}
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
