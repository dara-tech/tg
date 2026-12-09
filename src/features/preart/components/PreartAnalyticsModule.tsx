import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { analyticsService, visualizeService } from '../services/preartServices';
import { PreartPeriod } from './PreartPeriodPickerModal';

interface Props {
  siteCode: string;
  period?: PreartPeriod;
  mode: 'visualize' | 'country-analytics' | 'documents';
}

const KH_INDICATOR_LABELS: Record<string, string> = {
  '01_active_art_previous': '1. ចំនួនអ្នកជំងឺ ART សកម្មដល់ចុងត្រីមាសមុន',
  '02_active_pre_art_previous': '2. ចំនួនអ្នកជំងឺ Pre-ART សកម្មដល់ចុងត្រីមាសមុន',
  '03_newly_enrolled': '3. ចំនួនអ្នកជំងឺចុះឈ្មោះថ្មី',
  '04_retested_positive': '4. ចំនួនអ្នកជំងឺដែលវិជ្ជមានពីតេស្តបញ្ជាក់',
  '05_newly_initiated': '5. ចំនួនអ្នកជំងឺចាប់ផ្តើមព្យាបាលដោយ ARV ថ្មី',
  '05.1.1_art_same_day': '5.1.1. ក្នុងថ្ងៃតែមួយ',
  '05.1.2_art_1_7_days': '5.1.2. ពី ១ ទៅ ៧ ថ្ងៃ',
  '05.1.3_art_over_7_days': '5.1.3. ច្រើនជាង ៧ ថ្ងៃ',
  '05.2_art_with_tld': '5.2. ចាប់ផ្តើម ART ដោយ TLD',
  '05.3_art_pregnant': '5.3. ចំនួនអ្នកជំងឺ ART ថ្មីដែលមានផ្ទៃពោះ',
  '06_transfer_in': '6. បញ្ជូនចូល',
  '07_lost_and_return': '7. បោះបង់ហើយត្រឡប់',
  '08_tpt_new_start': '8. ចំនួនអ្នកជំងឺចាប់ផ្តើម TPT ក្នុងត្រីមាសនេះ',
  '09.1_dead': '9.1. ស្លាប់',
  '09.2_lost_to_followup': '9.2. បោះបង់',
  '09.3_transfer_out': '9.3. ផ្ទេរចេញ',
  '10_active_pre_art': '10. Pre-ART សកម្ម',
  '11_active_art_current': '11. ART សកម្ម',
  '11.1_eligible_mmd': '11.1. សមស្រប MMD',
  '11.2_mmd': '11.2. MMD',
  '11.3_tld': '11.3. TLD',
  '11.4_tpt_start': '11.4. ចាប់ផ្តើម TPT',
  '11.5_tpt_complete': '11.5. បញ្ចប់ TPT',
  '11.5.1_started_art_over_6m': '11.5.1. ចាប់ផ្តើម ART > 6M',
  '11.6_eligible_vl_test': '11.6. សមស្របតេស្ត VL',
  '11.7_vl_tested_12m': '11.7. VL ក្នុង 12M',
  '11.8_vl_suppression': '11.8. VL បង្ក្រាប',
  '11.9_eligible_eac_high_vl': '11.9. សមស្រប EAC',
  '11.10_eac_session_1': '11.10. EAC 1',
  '11.11_eac_session_2': '11.11. EAC 2',
  '11.12_eac_session_3': '11.12. EAC 3',
  '11.13_vl_followup_6m_after_eac': '11.13. VL តាមដាន ≤6M',
  '11.14_vl_followup_6m_apart_high_vl': '11.14. VL តាមដាន ≥6M',
};

function formatIndicatorLabel(item: any, idx: number): string {
  const id = String(item.id || item.indicatorId || '');
  if (id && KH_INDICATOR_LABELS[id]) return KH_INDICATOR_LABELS[id];
  const raw = item.label || item.name || item.title;
  if (raw && String(raw).trim()) return String(raw).trim();
  if (!id) return `សូចនាករ ${idx + 1}`;
  return id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildPeriodObjects(period?: PreartPeriod) {
  const year = period?.year || new Date().getFullYear();
  const vals = period?.values?.length ? period.values : [`Q4 ${year}`];
  const pad = (n: number) => String(n).padStart(2, '0');
  const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

  return vals.map((label) => {
    const qMatch = /^Q([1-4])\s+(\d{4})$/i.exec(label);
    if (qMatch) {
      const q = Number(qMatch[1]);
      const y = Number(qMatch[2]);
      if (q === 1) return { label, startDate: `${y}-01-01`, endDate: `${y}-03-31`, previousEndDate: `${y - 1}-12-31` };
      if (q === 2) return { label, startDate: `${y}-04-01`, endDate: `${y}-06-30`, previousEndDate: `${y}-03-31` };
      if (q === 3) return { label, startDate: `${y}-07-01`, endDate: `${y}-09-30`, previousEndDate: `${y}-06-30` };
      return { label, startDate: `${y}-10-01`, endDate: `${y}-12-31`, previousEndDate: `${y}-09-30` };
    }
    const yMatch = /^(\d{4})$/.exec(label);
    if (yMatch) {
      const y = Number(yMatch[1]);
      return { label, startDate: `${y}-01-01`, endDate: `${y}-12-31`, previousEndDate: `${y - 1}-12-31` };
    }
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mMatch = /^([A-Za-z]{3})\s+(\d{4})$/.exec(label);
    if (mMatch) {
      const mIdx = months.findIndex((m) => m.toLowerCase() === mMatch[1].toLowerCase()) + 1;
      const y = Number(mMatch[2]);
      if (mIdx >= 1) {
        const prevY = mIdx === 1 ? y - 1 : y;
        const prevM = mIdx === 1 ? 12 : mIdx - 1;
        return {
          label,
          startDate: `${y}-${pad(mIdx)}-01`,
          endDate: `${y}-${pad(mIdx)}-${pad(lastDay(y, mIdx))}`,
          previousEndDate: `${prevY}-${pad(prevM)}-${pad(lastDay(prevY, prevM))}`,
        };
      }
    }
    return { label, startDate: `${year}-10-01`, endDate: `${year}-12-31`, previousEndDate: `${year}-09-30` };
  });
}

export default function PreartAnalyticsModule({ siteCode, period, mode }: Props) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [resultsById, setResultsById] = useState<Record<string, any>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [programFilter, setProgramFilter] = useState<string>('all');

  const load = async () => {
    setLoading(true);
    setError(null);
    setExpandedId(null);
    setResultsById({});
    try {
      if (mode === 'visualize') {
        const res = await visualizeService.getCatalog();
        setData(res);
      } else if (mode === 'country-analytics') {
        const res = await analyticsService.getCountry(siteCode ? { siteCode } : undefined);
        setData(res);
      } else {
        const res = await analyticsService.getQueryReference();
        setData(res);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [siteCode, mode, period]);

  const toggleIndicator = async (item: any, idx: number) => {
    if (mode !== 'visualize') return;
    const id = String(item.id || item.indicatorId || idx);
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (resultsById[id]) return;

    setRunningId(id);
    try {
      const res = await visualizeService.run({
        indicatorId: id,
        indicatorIds: [id],
        siteCode: siteCode || 'ALL',
        periodType: period?.type || 'quarter',
        year: period?.year || 2026,
        periods: buildPeriodObjects(period),
      });
      setResultsById((prev) => ({ ...prev, [id]: res }));
    } catch (err: any) {
      setResultsById((prev) => ({ ...prev, [id]: { error: err?.message || 'Error' } }));
    } finally {
      setRunningId(null);
    }
  };

  const list: any[] = Array.isArray(data)
    ? data
    : data?.indicators ||
      data?.catalog ||
      data?.queries ||
      data?.provinces ||
      data?.sites ||
      data?.data ||
      data?.rows ||
      [];

  const programs = Array.from(
    new Set(list.map((it) => String(it.program || '').trim()).filter(Boolean))
  );

  const filteredList = (
    programFilter === 'all'
      ? list
      : list.filter((it) => String(it.program || '').trim() === programFilter)
  )
    .slice()
    .sort((a, b) =>
      String(a.id || a.indicatorId || '').localeCompare(
        String(b.id || b.indicatorId || ''),
        undefined,
        { numeric: true, sensitivity: 'base' }
      )
    );

  const PROGRAM_LABELS: Record<string, string> = {
    'adult-child': 'មនុស្សពេញវ័យ និងកុមារ',
    infant: 'ទារក (Infant)',
    pntt: 'PNTT',
  };

  return (
    <div className="space-y-4">
      {mode === 'visualize' && programs.length > 1 && !loading && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setProgramFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              programFilter === 'all'
                ? 'bg-tg-blue text-white'
                : 'bg-tg-surface border border-tg-border/15 text-tg-text-hint'
            }`}
          >
            ទាំងអស់ ({list.length})
          </button>
          {programs.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProgramFilter(p)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                programFilter === p
                  ? 'bg-tg-blue text-white'
                  : 'bg-tg-surface border border-tg-border/15 text-tg-text-hint'
              }`}
            >
              {PROGRAM_LABELS[p] || p}
            </button>
          ))}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-tg-blue" />
        </div>
      ) : filteredList.length > 0 ? (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
          {filteredList.slice(0, 60).map((item: any, idx: number) => {
            const id = String(item.id || item.indicatorId || idx);
            const isOpen = mode === 'visualize' && expandedId === id;
            const res = resultsById[id];
            const isRunning = runningId === id;
            const rows: any[] = Array.isArray(res)
              ? res
              : res?.rows || res?.data || res?.results || [];

            return (
              <div key={id}>
                <button
                  type="button"
                  onClick={() => toggleIndicator(item, idx)}
                  className="w-full text-left px-4 py-3.5 text-xs flex items-center justify-between gap-3 hover:bg-tg-bg/60 transition-colors"
                >
                  <span className="font-medium text-sm truncate">
                    {formatIndicatorLabel(item, idx)}
                  </span>
                  {mode === 'visualize' ? (
                    isOpen ? (
                      <ChevronDown className="w-4 h-4 text-tg-blue shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
                    )
                  ) : (
                    item.value !== undefined && (
                      <span className="font-semibold text-tg-blue shrink-0">
                        {String(item.value)}
                      </span>
                    )
                  )}
                </button>

                {isOpen && (
                  <div className="px-4 pb-3.5 pt-1 bg-tg-bg/40 border-t border-tg-border/10">
                    {isRunning ? (
                      <div className="flex items-center gap-2 py-2 text-xs text-tg-text-hint">
                        <Loader2 className="w-4 h-4 animate-spin text-tg-blue" />
                        <span>កំពុងដំណើរការ...</span>
                      </div>
                    ) : res?.error || rows.length === 0 ? (
                      <div className="py-2 text-xs text-tg-text-hint">
                        ពុំមានទិន្នន័យបង្ហាញ
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {rows.slice(0, 20).map((row: any, rIdx: number) => (
                          <div
                            key={rIdx}
                            className="flex items-center justify-between text-xs py-1 border-b border-tg-border/10 last:border-0"
                          >
                            <div>
                              <span className="font-medium">
                                {row.periodLabel || row.period || row.label || row.name || `លទ្ធផល ${rIdx + 1}`}
                              </span>
                              {(row.male !== undefined || row.female !== undefined) && (
                                <span className="ml-2 text-[11px] text-tg-text-hint">
                                  ប្រុស: {row.male ?? 0} · ស្រី: {row.female ?? 0}
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-tg-blue text-sm">
                              {Number(row.total ?? row.value ?? row.count ?? 0).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-6 text-center text-xs text-tg-text-hint">
          ពុំមានទិន្នន័យបង្ហាញ
        </div>
      )}
    </div>
  );
}
