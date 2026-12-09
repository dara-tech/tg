import React, { useState } from 'react';
import { ClipboardList, CheckCircle2, Loader2 } from 'lucide-react';
import { patient360Service } from '../services/preartServices';

interface Props {
  siteCode: string;
}

export default function PreartClinicalFormsModule({ siteCode }: Props) {
  const [formType, setFormType] = useState<'intake' | 'visit'>('intake');
  const [program, setProgram] = useState<'adult' | 'child' | 'infant'>('adult');
  const [clinicId, setClinicId] = useState('');
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sex, setSex] = useState('M');
  const [age, setAge] = useState('');
  const [whoStage, setWhoStage] = useState('1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResultMsg(null);
    if (!siteCode) {
      setError('Please select a site first.');
      return;
    }
    if (!clinicId.trim()) {
      setError('Clinic ID is required.');
      return;
    }
    setSubmitting(true);
    try {
      if (formType === 'intake') {
        await patient360Service.createRegistration(siteCode, {
          clinicId: clinicId.trim(),
          program,
          sex,
          age: age ? Number(age) : undefined,
          firstVisitDate: visitDate,
          notes,
        });
        setResultMsg(`Patient ${clinicId.trim()} registered successfully.`);
      } else {
        await patient360Service.createVisit(siteCode, {
          clinicId: clinicId.trim(),
          program,
          visitDate,
          whoStage,
          notes,
        });
        setResultMsg(`Visit recorded for ${clinicId.trim()}.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to submit form');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-emerald-500" />
          Clinical Forms
        </h2>
        <div className="flex rounded-xl border border-black/10 dark:border-white/10 p-0.5 bg-black/5 dark:bg-white/5 text-xs">
          <button
            type="button"
            onClick={() => setFormType('intake')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              formType === 'intake' ? 'bg-white dark:bg-zinc-800 shadow-sm' : 'opacity-65'
            }`}
          >
            Patient Intake
          </button>
          <button
            type="button"
            onClick={() => setFormType('visit')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              formType === 'visit' ? 'bg-white dark:bg-zinc-800 shadow-sm' : 'opacity-65'
            }`}
          >
            Follow-up Visit
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}
      {resultMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {resultMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 p-4 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium opacity-75">Program</label>
            <select
              value={program}
              onChange={(e) => setProgram(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm"
            >
              <option value="adult">Adult</option>
              <option value="child">Child</option>
              <option value="infant">Infant (PMTCT)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium opacity-75">Clinic ID *</label>
            <input
              type="text"
              value={clinicId}
              onChange={(e) => setClinicId(e.target.value)}
              placeholder="e.g. 000123"
              className="w-full px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium opacity-75">
              {formType === 'intake' ? 'First Visit Date' : 'Visit Date'}
            </label>
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm"
            />
          </div>
          {formType === 'intake' ? (
            <>
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-75">Sex</label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm"
                >
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-75">Age</label>
                <input
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Years"
                  className="w-full px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm"
                />
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <label className="text-xs font-medium opacity-75">WHO Stage</label>
              <select
                value={whoStage}
                onChange={(e) => setWhoStage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm"
              >
                <option value="1">Stage 1</option>
                <option value="2">Stage 2</option>
                <option value="3">Stage 3</option>
                <option value="4">Stage 4</option>
              </select>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium opacity-75">Clinical Notes</label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional clinical notes..."
            className="w-full px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-50 inline-flex items-center gap-2"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          {formType === 'intake' ? 'Save Registration' : 'Save Visit'}
        </button>
      </form>
    </div>
  );
}
