import React, { useEffect, useState } from 'react';
import { Search, User, Loader2, ArrowLeft, Calendar, Pill, Activity } from 'lucide-react';
import { patient360Service } from '../services/preartServices';

interface Props {
  siteCode: string;
}

export default function PreartPatient360Module({ siteCode }: Props) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPatients = async (q = '') => {
    setLoading(true);
    setError(null);
    try {
      const res = q.trim()
        ? await patient360Service.search(siteCode, q.trim(), 30)
        : await patient360Service.getPatients({ siteCode, limit: 30, page: 1 });
      const list = Array.isArray(res) ? res : res?.patients || res?.data || res?.results || [];
      setPatients(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load patients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, [siteCode]);

  const openDetail = async (patient: any) => {
    const clinicId = patient.clinicId || patient.ClinicID || patient.id;
    if (!clinicId) {
      setSelectedPatient(patient);
      return;
    }
    setDetailLoading(true);
    setError(null);
    try {
      const detail = await patient360Service.getDetail({
        siteCode: patient.siteCode || siteCode,
        clinicId,
      });
      setSelectedPatient(detail || patient);
    } catch (err: any) {
      setError(err?.message || 'Failed to load patient 360 detail');
      setSelectedPatient(patient);
    } finally {
      setDetailLoading(false);
    }
  };

  if (selectedPatient) {
    const profile = selectedPatient.patient || selectedPatient.profile || selectedPatient;
    const visits = selectedPatient.visits || [];
    const drugs = selectedPatient.drugs || selectedPatient.regimens || [];

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedPatient(null)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Patient List
        </button>

        {detailLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 text-white flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold">
                    {profile.fullName || profile.name || profile.clinicId || profile.ClinicID || 'Patient'}
                  </h3>
                  <p className="text-xs opacity-65">
                    Clinic ID: {profile.clinicId || profile.ClinicID || '—'} · Sex: {profile.sex || profile.Sex || '—'} · Age: {profile.age ?? profile.Age ?? '—'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-black/5 dark:border-white/5 text-xs">
                <div><span className="opacity-55">ART No:</span> <span className="font-medium">{profile.artNumber || profile.ART || '—'}</span></div>
                <div><span className="opacity-55">Status:</span> <span className="font-medium">{profile.status || profile.Status || '—'}</span></div>
                <div><span className="opacity-55">Site:</span> <span className="font-medium">{profile.siteCode || siteCode || '—'}</span></div>
                <div><span className="opacity-55">First Visit:</span> <span className="font-medium">{profile.firstVisitDate || profile.DaFirstVisit || '—'}</span></div>
              </div>
            </div>

            {drugs.length > 0 && (
              <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 p-4 space-y-2">
                <h4 className="text-sm font-semibold flex items-center gap-1.5">
                  <Pill className="w-4 h-4 text-emerald-500" />
                  Regimens / Drugs ({drugs.length})
                </h4>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {drugs.slice(0, 15).map((d: any, i: number) => (
                    <div key={i} className="text-xs flex items-center justify-between py-1.5 border-b border-black/5 dark:border-white/5 last:border-0">
                      <span className="font-medium">{d.drugName || d.DrugName || d.regimen || JSON.stringify(d)}</span>
                      <span className="opacity-60">{d.date || d.Da || ''}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 p-4 space-y-2">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-blue-500" />
                Visit History ({visits.length})
              </h4>
              {visits.length === 0 ? (
                <p className="text-xs opacity-60">No visits recorded.</p>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {visits.slice(0, 20).map((v: any, i: number) => (
                    <div key={i} className="text-xs flex items-center justify-between py-1.5 border-b border-black/5 dark:border-white/5 last:border-0">
                      <span className="font-medium flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 opacity-50" />
                        {v.visitDate || v.DaVisit || v.date || `Visit #${i + 1}`}
                      </span>
                      <span className="opacity-65">{v.whoStage || v.WHO || v.status || ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadPatients(query);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Clinic ID, ART No, or Name..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/40"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-orange-500 text-white text-sm font-medium hover:bg-orange-600 disabled:opacity-50"
        >
          Search
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
        </div>
      ) : patients.length === 0 ? (
        <div className="text-center py-12 text-xs opacity-60">
          No patients found{siteCode ? ` for site ${siteCode}` : ''}.
        </div>
      ) : (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
          {patients.map((p: any, idx: number) => (
            <button
              key={p.clinicId || p.ClinicID || idx}
              type="button"
              onClick={() => openDetail(p)}
              className="w-full text-left px-4 py-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] flex items-center justify-between gap-3 transition-colors"
            >
              <div>
                <div className="text-sm font-medium">
                  {p.fullName || p.name || p.clinicId || p.ClinicID || `Patient ${idx + 1}`}
                </div>
                <div className="text-xs opacity-60">
                  ID: {p.clinicId || p.ClinicID || '—'} · {p.sex || p.Sex || '—'} · Age {p.age ?? p.Age ?? '—'}
                </div>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10 opacity-80">
                {p.status || p.Status || 'View 360'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
