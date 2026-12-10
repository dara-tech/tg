import React, { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, RefreshCw } from 'lucide-react';
import { analyticsService } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';
import type { PreartPeriod } from './PreartPeriodPickerModal';
import {
  DashboardKpis,
  extractKpis,
  formatNumber,
  periodDisplayLabel,
  periodShortLabel,
  periodToQuery,
  previousQuarters,
  PeriodQuery,
  ratio,
  rowsOf,
  shiftPeriod,
} from './preartAnalytics';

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
  period: PreartPeriod;
  onNavigateModule: (mod: PreartModuleId) => void;
  enabledModules?: Record<string, boolean>;
}

interface ProvincePerformance {
  name: string;
  active: number;
}

interface DashboardData {
  kpis: DashboardKpis;
  previous: DashboardKpis | null;
  history: { label: string; active: number }[];
  provinces: ProvincePerformance[];
  periodLabel: string;
}

const dashboardCache = new Map<string, DashboardData>();
const inflightDashboard = new Map<string, Promise<DashboardData>>();

const EMPTY_KPIS: DashboardKpis = {
  active: 0,
  activeMale: 0,
  activeFemale: 0,
  enrolled: 0,
  initiated: 0,
  sameDay: 0,
  mmd: 0,
  tld: 0,
  vlEligible: 0,
  vlTested: 0,
  vlSuppressed: 0,
};

async function fetchRows(query: PeriodQuery, siteCode: string) {
  const res = siteCode
    ? await analyticsService.getSummary({ ...query, siteCode })
    : await analyticsService.getCountry(query);
  return rowsOf(res);
}

function aggregateProvinces(rows: Record<string, any>[]): ProvincePerformance[] {
  const byProvince = new Map<string, number>();
  for (const row of rows) {
    const label = String(row?.indicator ?? row?.Indicator ?? '').toLowerCase();
    if (!label.startsWith('11. active art')) continue;
    const name = String(row?.province_name || row?.provinceName || '').trim();
    if (!name) continue;
    const value = Number(row?.TOTAL ?? 0) || [
      Number(row?.Male_0_14 || 0),
      Number(row?.Female_0_14 || 0),
      Number(row?.Male_over_14 || 0),
      Number(row?.Female_over_14 || 0),
    ].reduce((a, b) => a + b, 0);
    byProvince.set(name, (byProvince.get(name) || 0) + value);
  }
  return [...byProvince.entries()]
    .map(([name, active]) => ({ name, active }))
    .filter((p) => p.active > 0)
    .sort((a, b) => b.active - a.active)
    .slice(0, 6);
}

async function fetchDashboard(siteCode: string, period: PreartPeriod): Promise<DashboardData> {
  const query = periodToQuery(period);
  const previousQuery = shiftPeriod(query, -1);
  const isCountry = !siteCode;
  const historyQueries = query.periodType === 'quarter' ? previousQuarters(query, 4) : [query];

  const [currentRows, previousRows, provinceRes, ...historyRows] = await Promise.all([
    fetchRows(query, siteCode),
    fetchRows(previousQuery, siteCode).catch(() => [] as Record<string, any>[]),
    isCountry ? analyticsService.getProvince(query).catch(() => null) : Promise.resolve(null),
    ...historyQueries.map((q) => fetchRows(q, siteCode).catch(() => [] as Record<string, any>[])),
  ]);

  const kpis = extractKpis(currentRows);
  const previous = previousRows.length > 0 ? extractKpis(previousRows) : null;
  const history =
    historyRows.length > 1
      ? historyRows.map((rows, idx) => ({
          label: periodShortLabel(historyQueries[idx]),
          active: extractKpis(rows).active,
        }))
      : [{ label: periodShortLabel(query), active: kpis.active }];

  return {
    kpis,
    previous,
    history,
    provinces: isCountry ? aggregateProvinces(rowsOf(provinceRes)) : [],
    periodLabel: periodDisplayLabel(period),
  };
}

function kpiRate(part: number, whole: number): string {
  return whole > 0 ? `${ratio(part, whole).toFixed(1)}%` : '—';
}

function DeltaBadge({ current, previous, label }: { current: number; previous: number; label: string }) {
  if (!previous || previous <= 0) return null;
  const pct = ((current - previous) / previous) * 100;
  if (!Number.isFinite(pct)) return null;
  const up = pct >= 0;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-tg-text-hint">
      <span
        className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
          up ? 'text-emerald-500' : 'text-tg-red'
        }`}
      >
        {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {Math.abs(pct).toFixed(1)}%
      </span>
      {label}
    </span>
  );
}

function QualityRow({ label, part, whole }: { label: string; part: number; whole: number }) {
  const pct = whole > 0 ? Math.min(100, ratio(part, whole)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-tg-text-secondary">{label}</span>
        <span className="font-mono font-semibold tabular-nums text-tg-text">
          {whole > 0 ? `${pct.toFixed(1)}%` : '—'}
        </span>
      </div>
      <div className="h-1 rounded-full bg-tg-bg overflow-hidden">
        <div className="h-full rounded-full bg-tg-blue/80" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function PreartDashboardModule({ siteCode, period, onNavigateModule, enabledModules }: Props) {
  const cacheKey = `${siteCode || '__all__'}|${period.type}|${period.values?.[0] || period.year}`;
  const [data, setData] = useState<DashboardData | null>(() => dashboardCache.get(cacheKey) ?? null);
  const [dataKey, setDataKey] = useState(cacheKey);
  const [loading, setLoading] = useState(() => !dashboardCache.has(cacheKey));
  const [error, setError] = useState<string | null>(null);

  const load = async (force = false) => {
    setError(null);
    if (!force) {
      const cached = dashboardCache.get(cacheKey);
      if (cached) {
        setData(cached);
        setDataKey(cacheKey);
        setLoading(false);
        return;
      }
    }
    setLoading(true);
    try {
      let request = inflightDashboard.get(cacheKey);
      if (!request) {
        request = fetchDashboard(siteCode, period);
        inflightDashboard.set(cacheKey, request);
        request.finally(() => inflightDashboard.delete(cacheKey)).catch(() => {});
      }
      const result = await request;
      dashboardCache.set(cacheKey, result);
      setData(result);
      setDataKey(cacheKey);
    } catch (err: any) {
      setError(err?.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [cacheKey]);

  const showSkeleton = loading && (!data || dataKey !== cacheKey);
  const active = data?.kpis ?? EMPTY_KPIS;
  const hasData =
    active.active > 0 || active.initiated > 0 || active.enrolled > 0 || active.vlTested > 0;

  const quickModules: { id: PreartModuleId; label: string; khmerName: string; iconUrl: string }[] = [
    { id: 'patient-360', label: 'Patient 360', khmerName: 'ស្វែងរកអ្នកជំងឺ', iconUrl: 'https://img.icons8.com/3d-fluency/94/user-group-man-woman.png' },
    { id: 'forms', label: 'Clinical Forms', khmerName: 'បំពេញទម្រង់ព្យាបាល', iconUrl: 'https://img.icons8.com/3d-fluency/94/medical-history.png' },
    { id: 'lab-app', label: 'Lab App', khmerName: 'លទ្ធផលពិសោធន៍', iconUrl: 'https://img.icons8.com/3d-fluency/94/test-tube.png' },
    { id: 'vcct', label: 'VCCT', khmerName: 'ប្រឹក្សា & តេស្ត', iconUrl: 'https://img.icons8.com/3d-fluency/94/heart-with-pulse.png' },
    { id: 'pmtct-infant', label: 'PMTCT Infant', khmerName: 'ម្តាយ & ទារក', iconUrl: 'https://img.icons8.com/3d-fluency/94/baby.png' },
    { id: 'reports', label: 'Reports', khmerName: 'របាយការណ៍', iconUrl: 'https://img.icons8.com/3d-fluency/94/combo-chart.png' },
    { id: 'dqa', label: 'DQA', khmerName: 'ត្រួតពិនិត្យទិន្នន័យ', iconUrl: 'https://img.icons8.com/3d-fluency/94/shield.png' },
    { id: 'visualize', label: 'Visualize', khmerName: 'ក្រាហ្វិក & សំណួរ', iconUrl: 'https://img.icons8.com/3d-fluency/94/bar-chart.png' },
    { id: 'country-analytics', label: 'Country Analytics', khmerName: 'វិភាគថ្នាក់ជាតិ', iconUrl: 'https://img.icons8.com/3d-fluency/94/globe.png' },
    { id: 'documents', label: 'Documents', khmerName: 'ឯកសារ', iconUrl: 'https://img.icons8.com/3d-fluency/94/folder-invoices.png' },
    { id: 'admin', label: 'Admin', khmerName: 'អ្នកប្រើ & សិទ្ធិ', iconUrl: 'https://img.icons8.com/3d-fluency/94/settings.png' },
  ];

  const maxHistory = Math.max(1, ...(data?.history.map((h) => h.active) ?? [1]));
  const femaleShare = active.active > 0 ? (active.activeFemale / active.active) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-tg-text-hint">
        <span className="truncate">
          {showSkeleton ? 'កំពុងផ្ទុក…' : data?.periodLabel || periodDisplayLabel(period)}
        </span>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-tg-blue disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          ធ្វើឱ្យស្រស់
        </button>
      </div>

      {error && <PreartErrorNotice message={error} onRetry={() => load(true)} />}

      {showSkeleton ? (
        <div className="space-y-3">
          <div className="h-[132px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface" />
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-[82px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface" />
            ))}
          </div>
          <div className="h-[168px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface" />
        </div>
      ) : (
        <>
          {!hasData && !error && (
            <div className="rounded-2xl border border-tg-border/15 bg-tg-surface px-4 py-6 text-center">
              <p className="text-[13px] font-medium text-tg-text">មិនទាន់មានទិន្នន័យសម្រាប់រយៈពេលនេះ</p>
              <p className="mt-1 text-[11px] text-tg-text-hint">
                No warehouse data for {data?.periodLabel || periodDisplayLabel(period)}.
              </p>
            </div>
          )}

          {hasData && (
            <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-wider text-tg-text-hint">
                    អ្នកជំងឺ ART សកម្ម
                  </div>
                  <div className="mt-1 text-[28px] font-bold leading-none tabular-nums">
                    {formatNumber(active.active)}
                  </div>
                  <div className="mt-1.5">
                    <DeltaBadge
                      current={active.active}
                      previous={data?.previous?.active ?? 0}
                      label={`ធៀប ${periodShortLabel(shiftPeriod(periodToQuery(period), -1))}`}
                    />
                  </div>
                </div>
                <div className="shrink-0 rounded-full bg-tg-bg px-2.5 py-1 text-[11px] font-medium text-tg-text-hint">
                  {siteCode || 'Cambodia'}
                </div>
              </div>

              {active.active > 0 && active.activeMale + active.activeFemale > 0 && (
                <div className="mt-3.5 space-y-1.5">
                  <div className="flex h-1.5 overflow-hidden rounded-full bg-tg-bg">
                    <div className="h-full bg-tg-blue" style={{ width: `${femaleShare}%` }} />
                    <div className="h-full bg-tg-text-hint/40" style={{ width: `${100 - femaleShare}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-tg-text-hint">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-tg-text-hint/50" />
                      ប្រុស {formatNumber(active.activeMale)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-tg-blue" />
                      ស្រី {formatNumber(active.activeFemale)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {hasData && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-3.5">
                <div className="text-[11px] text-tg-text-hint">ចាប់ផ្តើម ART ថ្មី</div>
                <div className="mt-1 text-xl font-bold tabular-nums">{formatNumber(active.initiated)}</div>
                <div className="mt-0.5 text-[10px] text-tg-text-hint">
                  ថ្ងៃតែមួយ {kpiRate(active.sameDay, active.initiated)}
                </div>
              </div>
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-3.5">
                <div className="text-[11px] text-tg-text-hint">ចុះឈ្មោះថ្មី</div>
                <div className="mt-1 text-xl font-bold tabular-nums">{formatNumber(active.enrolled)}</div>
                <div className="mt-0.5 text-[10px] text-tg-text-hint">
                  Newly enrolled
                </div>
              </div>
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-3.5">
                <div className="text-[11px] text-tg-text-hint">គម្រប MMD</div>
                <div className="mt-1 text-xl font-bold tabular-nums">{kpiRate(active.mmd, active.active)}</div>
                <div className="mt-0.5 text-[10px] text-tg-text-hint">{formatNumber(active.mmd)} នាក់</div>
              </div>
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-3.5">
                <div className="text-[11px] text-tg-text-hint">បង្រ្គាប់ VL</div>
                <div className="mt-1 text-xl font-bold tabular-nums">
                  {kpiRate(active.vlSuppressed, active.vlTested)}
                </div>
                <div className="mt-0.5 text-[10px] text-tg-text-hint">
                  ធ្វើតេស្ត {formatNumber(active.vlTested)}
                </div>
              </div>
            </div>
          )}

          {hasData && data && data.history.length > 1 && (
            <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold">និន្នាការ ART សកម្ម</span>
                <span className="text-[10px] text-tg-text-hint">4 ត្រីមាស</span>
              </div>
              <div className="mt-4 flex h-24 items-end gap-2">
                {data.history.map((h) => (
                  <div key={h.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-[9px] tabular-nums text-tg-text-hint">
                      {h.active > 0 ? formatNumber(h.active) : '–'}
                    </span>
                    <div
                      className="w-full rounded-t-md bg-tg-blue/70"
                      style={{ height: `${Math.max(4, (h.active / maxHistory) * 100)}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex gap-2">
                {data.history.map((h) => (
                  <span key={h.label} className="flex-1 text-center text-[9px] text-tg-text-hint">
                    {h.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {hasData && (
            <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4 space-y-3">
              <div className="text-[12px] font-semibold">គុណភាពព្យាបាល</div>
              <QualityRow label="MMD coverage" part={active.mmd} whole={active.active} />
              <QualityRow label="TLD coverage" part={active.tld} whole={active.active} />
              <QualityRow label="VL tested" part={active.vlTested} whole={active.vlEligible} />
              <QualityRow label="VL suppression" part={active.vlSuppressed} whole={active.vlTested} />
            </div>
          )}

          {data && data.provinces.length > 0 && (
            <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold">អនុវត្តតាមខេត្ត</span>
                <span className="text-[10px] text-tg-text-hint">ART សកម្ម</span>
              </div>
              {data.provinces.map((p) => (
                <div key={p.name} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-tg-text-secondary">{p.name}</span>
                    <span className="ml-2 shrink-0 font-mono font-semibold tabular-nums">
                      {formatNumber(p.active)}
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-tg-bg overflow-hidden">
                    <div
                      className="h-full rounded-full bg-tg-blue/70"
                      style={{ width: `${(p.active / data.provinces[0].active) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="space-y-3 pt-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-tg-text-hint px-0.5">
          ម៉ូឌុល
        </div>
        <div className="grid grid-cols-4 gap-y-6 gap-x-2">
          {quickModules
            .filter((m) => !enabledModules || enabledModules[m.id] !== false)
            .map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onNavigateModule(m.id)}
              className="flex flex-col items-center text-center group active:scale-95 transition-transform focus:outline-none"
            >
              <div className="relative flex h-[74px] w-[74px] items-center justify-center rounded-[22px] bg-tg-surface p-3 shadow-[0_10px_24px_-16px_rgba(0,0,0,0.8)] transition-transform group-hover:scale-[1.04]">
                <img src={m.iconUrl} alt={m.label} className="h-full w-full object-contain" />
              </div>
              <span className="mt-2 text-[13px] font-semibold leading-tight text-tg-text transition-colors group-hover:text-tg-blue line-clamp-1">
                {m.label}
              </span>
              <span className="mt-0.5 text-[11px] font-medium leading-tight text-tg-text-hint line-clamp-1">
                {m.khmerName}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
