import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { SiteInfo } from '../services/preartServices';

interface Props {
  open: boolean;
  sites: SiteInfo[];
  selectedSiteCode: string;
  onClose: () => void;
  onApply: (siteCode: string) => void;
}

const getSiteCode = (s: SiteInfo) =>
  String(s.siteCode || (s as any).code || (s as any).site_code || (s as any).id || '').trim();

export default function PreartSitePickerModal({
  open,
  sites,
  selectedSiteCode,
  onClose,
  onApply,
}: Props) {
  const [filter, setFilter] = useState('');
  const [draftSiteCode, setDraftSiteCode] = useState(selectedSiteCode);
  const [cambodiaExpanded, setCambodiaExpanded] = useState(true);
  const [expandedProvinces, setExpandedProvinces] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const map = new Map<string, SiteInfo[]>();
    for (const s of sites) {
      const prov = String(s.province || s.provinceName || 'Other').trim() || 'Other';
      const name = String(s.siteName || s.name || '').toLowerCase();
      const code = getSiteCode(s).toLowerCase();
      if (q && !prov.toLowerCase().includes(q) && !name.includes(q) && !code.includes(q)) {
        continue;
      }
      if (!map.has(prov)) map.set(prov, []);
      map.get(prov)!.push(s);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [sites, filter]);

  if (!open) return null;

  const toggleProvince = (prov: string) => {
    setExpandedProvinces((prev) => ({ ...prev, [prov]: !prev[prov] }));
  };

  const draftLabel = draftSiteCode
    ? (() => {
        const found = sites.find((s) => getSiteCode(s) === draftSiteCode);
        return found ? `${getSiteCode(found)} - ${found.siteName || found.name || ''}` : draftSiteCode;
      })()
    : 'Cambodia';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[82vh] bg-tg-surface border-t sm:border border-tg-border/15 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-4 py-3.5 border-b border-tg-border/15">
          <div>
            <h2 className="text-base font-semibold">Select Site</h2>
            <p className="text-xs text-tg-text-hint">Choose a site by province.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-tg-bg"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-tg-border/10">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-tg-text-hint" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter sites..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-tg-border/15 bg-tg-bg text-sm focus:outline-none focus:ring-2 focus:ring-tg-blue/40"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-1.5">
          <div className="flex items-center gap-2 px-2 py-2 rounded-xl bg-tg-bg/60">
            <button
              type="button"
              onClick={() => setCambodiaExpanded((v) => !v)}
              className="p-1 rounded-lg border border-tg-border/15 bg-tg-surface"
            >
              {cambodiaExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setDraftSiteCode('')}
              className="flex-1 flex items-center gap-2 text-left text-sm font-semibold"
            >
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  draftSiteCode === ''
                    ? 'bg-tg-blue border-tg-blue text-white'
                    : 'border-tg-border/40'
                }`}
              >
                {draftSiteCode === '' && <Check className="w-3 h-3" />}
              </span>
              <span>Cambodia</span>
              <span className="text-xs font-normal text-tg-text-hint">
                ({grouped.length} provinces)
              </span>
            </button>
          </div>

          {cambodiaExpanded && (
            <div className="pl-4 border-l border-tg-border/15 ml-4 space-y-1.5">
              {grouped.map(([prov, provSites]) => {
                const isExpanded = filter.trim() ? true : !!expandedProvinces[prov];
                return (
                  <div key={prov} className="space-y-1">
                    <div className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-tg-bg/50">
                      <button
                        type="button"
                        onClick={() => toggleProvince(prov)}
                        className="p-1 rounded-lg border border-tg-border/15 bg-tg-surface"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleProvince(prov)}
                        className="flex-1 flex items-center gap-2 text-left text-sm font-medium"
                      >
                        <span>{prov}</span>
                        <span className="text-xs text-tg-text-hint">({provSites.length})</span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="pl-4 border-l border-tg-border/15 ml-4 space-y-1">
                        {provSites.map((s) => {
                          const code = getSiteCode(s);
                          const selected = draftSiteCode !== '' && draftSiteCode === code;
                          return (
                            <button
                              key={code || s.siteName || s.name}
                              type="button"
                              onClick={() => setDraftSiteCode(code)}
                              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                                selected ? 'bg-tg-blue/10 text-tg-blue font-semibold' : 'hover:bg-tg-bg/60'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'bg-tg-blue border-tg-blue text-white'
                                    : 'border-tg-border/40'
                                }`}
                              >
                                {selected && <Check className="w-3 h-3" />}
                              </span>
                              <span className="truncate">
                                {code ? `${code} - ` : ''}{s.siteName || s.name || code}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-tg-border/15 bg-tg-surface">
          <div className="text-xs text-tg-text-hint truncate">
            Draft: <span className="text-tg-blue font-medium">{draftLabel}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl text-xs font-medium text-tg-text-hint hover:bg-tg-bg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draftSiteCode);
                onClose();
              }}
              className="px-4 py-1.5 rounded-xl bg-tg-blue text-white text-xs font-semibold hover:opacity-90"
            >
              Apply Selection
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
