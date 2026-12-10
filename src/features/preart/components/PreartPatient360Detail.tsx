import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { patient360Service } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';
import {
  ageFromDob,
  DrugEntry,
  flattenDrugs,
  formatDateValue,
  mergeProfileSection,
} from './preartPatient360';

interface Props {
  siteCode: string;
  clinicId: string;
  initialProgram?: string;
  onBack: () => void;
}

type DetailTab = 'overview' | 'visits' | 'labs' | 'drugs' | 'status' | 'timeline';

const TABS: { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'ទូទៅ' },
  { id: 'visits', label: 'ពិនិត្យ' },
  { id: 'labs', label: 'ឡាប' },
  { id: 'drugs', label: 'ថ្នាំ' },
  { id: 'status', label: 'ស្ថានភាព' },
  { id: 'timeline', label: 'ប្រវត្តិ' },
];

const PROGRAM_LABELS: Record<string, string> = {
  adult: 'មនុស្សពេញវ័យ',
  pntt: 'PNTT',
  child: 'កុមារ',
  infant: 'ទារក',
};

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] text-tg-text-hint truncate">{label}</div>
      <div className="text-[12px] font-medium text-tg-text truncate">{value || '—'}</div>
    </div>
  );
}

function SectionSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-[54px] animate-pulse rounded-xl border border-tg-border/10 bg-tg-surface" />
      ))}
    </div>
  );
}

function EmptySection() {
  return (
    <div className="rounded-2xl border border-tg-border/15 bg-tg-surface px-4 py-8 text-center text-[11px] text-tg-text-hint">
      មិនមានទិន្នន័យ
    </div>
  );
}

export default function PreartPatient360Detail({ siteCode, clinicId, initialProgram, onBack }: Props) {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [program, setProgram] = useState(initialProgram || 'adult');
  const [tab, setTab] = useState<DetailTab>('overview');
  const [loadedTabs, setLoadedTabs] = useState<Record<string, boolean>>({});
  const [sectionLoading, setSectionLoading] = useState(false);
  const seqRef = useRef(0);
  const inflightRef = useRef<Set<string>>(new Set());

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await patient360Service.getDetail({ siteCode, clinicId });
      setProfile(res);
      const programs: string[] = Array.isArray(res?.programs) ? res.programs : [];
      const first = initialProgram && programs.includes(initialProgram)
        ? initialProgram
        : programs.includes('adult')
        ? 'adult'
        : programs[0] || 'adult';
      setProgram(first);
      setLoadedTabs({});
    } catch (err: any) {
      setError(err?.message || 'Failed to load patient record');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
    setTab('overview');
  }, [siteCode, clinicId]);

  const ensureTab = async (nextTab: DetailTab, nextProgram: string) => {
    if (nextTab === 'overview') return;
    const key = `${nextProgram}:${nextTab}`;
    if (loadedTabs[key] || inflightRef.current.has(key)) return;
    inflightRef.current.add(key);
    const seq = seqRef.current;
    setSectionLoading(true);
    try {
      const res = await patient360Service.getDetail({
        siteCode,
        clinicId,
        tab: nextTab,
        program: nextProgram,
      });
      if (seq !== seqRef.current) return;
      setProfile((prev: any) => mergeProfileSection(prev, res, nextProgram));
      setLoadedTabs((prev) => ({ ...prev, [key]: true }));
    } catch (err: any) {
      setError(err?.message || 'Failed to load section');
    } finally {
      inflightRef.current.delete(key);
      if (seq === seqRef.current) setSectionLoading(false);
    }
  };

  useEffect(() => {
    if (!profile) return;
    if (tab === 'overview') return;
    ensureTab(tab, program);
  }, [tab, program, profile, loadedTabs]);

  const summary = profile?.summary || {};
  const block = profile?.sections?.[program] || {};
  const highlights: any[] = profile?.clinical?.highlights || [];
  const alerts: any[] = profile?.clinical?.alerts || [];
  const programs: string[] = Array.isArray(profile?.programs) ? profile.programs : [];
  const counts = profile?.countsByProgram?.[program] || {};

  const tabCount = (id: DetailTab) => {
    if (id === 'visits') return counts.visits ?? block?.visits?.length;
    if (id === 'labs') return counts.labTests ?? block?.labTests?.length;
    if (id === 'status') return counts.patientStatus ?? block?.patientStatus?.length;
    if (id === 'timeline') return (profile?.timelineAll || profile?.timeline || []).length;
    return undefined;
  };

  const drugs: DrugEntry[] = flattenDrugs(block);
  const latestVisit = block?.visits?.[0];
  const timeline: any[] = profile?.timelineAll?.length ? profile.timelineAll : profile?.timeline || [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-tg-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          ត្រឡប់
        </button>
        <button
          type="button"
          onClick={() => loadProfile()}
          disabled={loading}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-tg-blue disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          ធ្វើឱ្យស្រស់
        </button>
      </div>

      {error && <PreartErrorNotice message={error} onRetry={() => loadProfile()} />}

      {loading && !profile ? (
        <div className="space-y-3">
          <div className="h-[148px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface" />
          <div className="h-10 animate-pulse rounded-xl border border-tg-border/10 bg-tg-surface" />
          <SectionSkeleton />
        </div>
      ) : profile ? (
        <>
          <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider text-tg-text-hint">
                  {summary.patientType || PROGRAM_LABELS[program] || 'Patient'}
                </div>
                <div className="mt-0.5 text-lg font-bold">#{summary.clinicId || clinicId}</div>
                <div className="text-[11px] text-tg-text-hint">
                  {summary.sex || '—'} · {ageFromDob(summary.dateOfBirth)} · {summary.province || '—'}
                </div>
              </div>
              {summary.artNumber ? (
                <span className="shrink-0 rounded-full bg-tg-blue/15 px-2.5 py-1 text-[10px] font-semibold text-tg-blue">
                  ART {summary.artNumber}
                </span>
              ) : null}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-tg-border/10 pt-3">
              <InfoRow label="លេខ ART" value={summary.artNumber} />
              <InfoRow label="មកដំបូង" value={formatDateValue(summary.firstVisit)} />
              <InfoRow label="ថ្ងៃកំណើត" value={formatDateValue(summary.dateOfBirth)} />
              <InfoRow label="សញ្ជាតិ" value={summary.nationality} />
              <InfoRow label="TPT" value={summary.tpt} />
              <InfoRow label="ប្រតិកម្មថ្នាំ" value={summary.allergy} />
            </div>
          </div>

          {programs.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
              {programs.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setProgram(p);
                    setLoadedTabs({});
                    seqRef.current += 1;
                  }}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    program === p
                      ? 'bg-tg-blue/15 text-tg-blue'
                      : 'bg-tg-surface text-tg-text-hint hover:text-tg-text'
                  }`}
                >
                  {PROGRAM_LABELS[p] || p}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
            {TABS.map((t) => {
              const count = tabCount(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    tab === t.id
                      ? 'bg-tg-blue/15 text-tg-blue'
                      : 'bg-tg-surface text-tg-text-hint hover:text-tg-text'
                  }`}
                >
                  {t.label}
                  {count != null && count > 0 ? ` · ${count}` : ''}
                </button>
              );
            })}
          </div>

          {sectionLoading && tab !== 'overview' ? (
            <SectionSkeleton />
          ) : tab === 'overview' ? (
            <div className="space-y-3">
              {alerts.length > 0 && (
                <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3 space-y-1">
                  {alerts.map((a: any, i: number) => (
                    <div key={i} className="text-[11px] text-amber-500">
                      {a?.message || a?.label || a?.text || String(a)}
                    </div>
                  ))}
                </div>
              )}

              {latestVisit && (
                <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold">ពិនិត្យចុងក្រោយ</span>
                    <span className="text-[10px] text-tg-text-hint">
                      {formatDateValue(latestVisit.DatVisit)}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    <InfoRow label="ប្រភេទ" value={latestVisit.TypeVisit_label} />
                    <InfoRow label="WHO" value={latestVisit.WHO_label} />
                    <InfoRow
                      label="ទម្ងន់ / កម្ពស់"
                      value={`${latestVisit.Weight || '—'} kg · ${latestVisit.Height || '—'} m`}
                    />
                    <InfoRow label="សម្ពាធឈាម" value={latestVisit.Blood} />
                    <InfoRow label="ARV" value={latestVisit.ARVreg_label} />
                    <InfoRow label="ណាត់បន្ទាប់" value={formatDateValue(latestVisit.DaApp)} />
                  </div>
                </div>
              )}

              {Array.isArray(block?.pntt) && block.pntt.length > 0 && (
                <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4">
                  <div className="text-[12px] font-semibold">PNTT ({block.pntt.length})</div>
                  <div className="mt-2 space-y-2">
                    {block.pntt.slice(0, 5).map((row: any, i: number) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="tabular-nums text-tg-text-secondary">
                          {formatDateValue(row.DaVisit)}
                        </span>
                        <span className="text-tg-text-hint truncate">
                          {[row.SexHIV_label, row.Drug_label, row.Pill_label].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface p-4">
                <div className="text-[12px] font-semibold">សង្ខេបគ្លីនិក</div>
                {highlights.length === 0 ? (
                  <p className="mt-2 text-[11px] text-tg-text-hint">មិនមានទិន្នន័យ</p>
                ) : (
                  <div className="mt-2 divide-y divide-tg-border/10">
                    {highlights.map((h: any, i: number) => (
                      <div key={i} className="py-1.5">
                        <div className="text-[10px] text-tg-text-hint">{h.label}</div>
                        <div className="text-[12px] font-medium">{h.value ?? '—'}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : tab === 'visits' ? (
            !block?.visits?.length ? (
              <EmptySection />
            ) : (
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
                {block.visits.map((v: any, i: number) => (
                  <div key={v.Vid || i} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold tabular-nums">
                        {formatDateValue(v.DatVisit)}
                      </span>
                      <span className="text-[10px] text-tg-text-hint">
                        {v.TypeVisit_label || '—'}
                      </span>
                    </div>
                    <div className="text-[11px] text-tg-text-secondary">
                      {[v.WHO_label, v.ARVreg_label, v.Weight ? `${v.Weight} kg` : '', v.Blood]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <div className="text-[10px] text-tg-text-hint">
                      ណាត់បន្ទាប់ {formatDateValue(v.DaApp)}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'labs' ? (
            !block?.labTests?.length ? (
              <EmptySection />
            ) : (
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
                {block.labTests.map((l: any, i: number) => (
                  <div key={l.TestID || i} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold tabular-nums">
                        {formatDateValue(l.Dat)}
                      </span>
                      <span className="text-[10px] text-tg-text-hint">{l.TestID || ''}</span>
                    </div>
                    <div className="text-[11px] text-tg-text-secondary">
                      {[
                        l.CD4 !== '' && l.CD4 != null ? `CD4 ${l.CD4}` : '',
                        l.HIVLoad !== '' && l.HIVLoad != null ? `VL ${l.HIVLoad}` : '',
                        l.CD8 !== '' && l.CD8 != null ? `CD8 ${l.CD8}` : '',
                        l.HCV !== '' && l.HCV != null ? `HCV ${l.HCV}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'drugs' ? (
            drugs.length === 0 ? (
              <EmptySection />
            ) : (
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
                {drugs.map((d, i) => (
                  <div key={`${d.group}-${i}`} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium truncate">{d.name}</div>
                      <div className="text-[10px] text-tg-text-hint">
                        {[d.group, d.dose, d.status].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] tabular-nums text-tg-text-hint">{d.date}</span>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'status' ? (
            !block?.patientStatus?.length ? (
              <EmptySection />
            ) : (
              <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
                {block.patientStatus.map((s: any, i: number) => (
                  <div key={i} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12px] font-medium">{s.Status_label || '—'}</div>
                      {s.Cause ? (
                        <div className="text-[10px] text-tg-text-hint">{s.Cause}</div>
                      ) : null}
                    </div>
                    <span className="text-[10px] tabular-nums text-tg-text-hint">
                      {formatDateValue(s.Da)}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : !timeline.length ? (
            <EmptySection />
          ) : (
            <div className="rounded-2xl border border-tg-border/15 bg-tg-surface divide-y divide-tg-border/10 overflow-hidden">
              {timeline.map((row: any, i: number) => (
                <div key={i} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] tabular-nums text-tg-text-hint">
                      {formatDateValue(row.date)}
                    </span>
                    <span className="rounded-full bg-tg-bg px-2 py-0.5 text-[9px] uppercase tracking-wider text-tg-text-hint">
                      {row.type || 'record'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-tg-text">{row.label || '—'}</div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
