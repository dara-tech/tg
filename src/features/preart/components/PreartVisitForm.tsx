import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronsUpDown, Loader2, Save } from 'lucide-react';
import { patient360Service } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';
import {
  PreartChoice,
  PreartDrugEditor,
  PreartFormGroup,
  PreartFormSection,
  PreartTextField,
  PreartYesNoList,
} from './PreartFormControls';
import {
  PreartDrugRow,
  drugsForVisit,
  inputDate,
  stripDrugIds,
  textValue,
} from './preartForms';

interface Props {
  siteCode: string;
  clinicId: string;
  vid: string;
  onBack: () => void;
  onSaved: (vid: string) => void;
}

const SYMPTOMS = [
  { key: 'Cough', label: 'ក្អក ឬ ហត់' },
  { key: 'Fever', label: 'គ្រុនក្តៅ' },
  { key: 'LossWeight', label: 'ស្រកទម្ងន់' },
  { key: 'Sweet', label: 'បែកញើសយប់' },
  { key: 'Urinate', label: 'នោមឈឺ ឬ ញឹកញាប់' },
  { key: 'Genital', label: 'ធ្លាក់ស ឬ ហូរទឹករំអិល' },
  { key: 'Chemnah', label: 'ដំបៅប្រដាប់បន្តពូជ' },
];

const SIDE_EFFECTS = [
  { key: 'Moderate', label: 'ស្លេកស្លាំងខ្លាំង' },
  { key: 'Renal', label: 'ខ្សោយតម្រងនោម' },
  { key: 'Rash', label: 'រមាស់' },
  { key: 'Hepatitis', label: 'រលាកថ្លើម' },
  { key: 'Peripheral', label: 'ស្ពឹកចុងដៃជើង' },
  { key: 'Neutropenia', label: 'ខ្វះគ្រាប់ឈាមស' },
  { key: 'Hyperlipidemia', label: 'ឡើងជាតិខ្លាញ់' },
  { key: 'Lactic', label: 'Lactic acidosis' },
  { key: 'Jaundice', label: 'លឿងស្បែក' },
];

const COUNSELING: { key: string; label: string }[] = [
  { key: 'Preven', label: 'ការការពារការចម្លងរោគ' },
  { key: 'Adherence', label: 'ការលេបថ្នាំទៀងទាត់' },
  { key: 'Space', label: 'ផែនការគ្រួសារ' },
  { key: 'TBInfect', label: 'ការបង្ការការចម្លងរបេង' },
  { key: 'Partner', label: 'ការស្វែងរកដៃគូ' },
  { key: 'Condom', label: 'ការប្រើប្រាស់ស្រោមអនាម័យ' },
];

const PAGES = [
  { id: 'visit', title: 'ព័ត៌មានការពិនិត្យ', short: 'ពិនិត្យ' },
  { id: 'plan', title: 'ផែនការការព្យាបាល', short: 'ព្យាបាល' },
];

let drugOptionsCache: string[] | null = null;

export default function PreartVisitForm({ siteCode, clinicId, vid, onBack, onSaved }: Props) {
  const isEdit = vid !== 'new';
  const [form, setForm] = useState<Record<string, any>>({ ClinicID: clinicId });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drugOptions, setDrugOptions] = useState<string[]>(drugOptionsCache || []);
  const [openPages, setOpenPages] = useState<Set<string>>(() => new Set(['visit']));
  const pageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (drugOptionsCache) return;
    let cancelled = false;
    patient360Service
      .getDrugs(siteCode)
      .then((res: any) => {
        if (cancelled) return;
        const list = Array.isArray(res?.drugs)
          ? Array.from(
              new Set(
                res.drugs
                  .map((d: unknown) => String(d).trim())
                  .filter((d: string) => d.length > 0)
              )
            )
          : [];
        drugOptionsCache = list as string[];
        setDrugOptions(list as string[]);
      })
      .catch(() => {
        if (!cancelled) setDrugOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [siteCode]);

  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    patient360Service
      .getDetail({ siteCode, clinicId, program: 'adult', tab: 'timeline' })
      .then((res: any) => {
        if (cancelled) return;
        const block = res?.sections?.adult;
        const visit = (block?.visits || []).find(
          (v: any) => String(v?.Vid) === String(vid)
        );
        if (!visit) throw new Error('Visit not found');
        const drugs = drugsForVisit(block, vid);
        setForm((prev) => ({ ...prev, ...visit, ...drugs }));
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Failed to load visit');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [siteCode, clinicId, vid, isEdit]);

  const set = (key: string, value: unknown) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const setDrugs = (key: 'arvDrugs' | 'tbDrugs' | 'oiDrugs', rows: PreartDrugRow[]) => {
    set(key, rows);
  };

  const togglePage = (id: string) => {
    setOpenPages((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const goToPage = (id: string) => {
    setOpenPages((prev) => new Set(prev).add(id));
    requestAnimationFrame(() => {
      pageRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const allOpen = openPages.size >= PAGES.length;
  const toggleAll = () => {
    setOpenPages(allOpen ? new Set() : new Set(PAGES.map((p) => p.id)));
  };

  const handleSave = async () => {
    if (!siteCode) {
      setError('Please select a site first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        arvDrugs: stripDrugIds(Array.isArray(form.arvDrugs) ? form.arvDrugs : []),
        tbDrugs: stripDrugIds(Array.isArray(form.tbDrugs) ? form.tbDrugs : []),
        oiDrugs: stripDrugIds(Array.isArray(form.oiDrugs) ? form.oiDrugs : []),
      };
      const res: any = isEdit
        ? await patient360Service.updateVisit(vid, siteCode, payload)
        : await patient360Service.createVisit(siteCode, payload);
      onSaved(String(res?.vid || vid));
    } catch (err: any) {
      setError(err?.message || 'Failed to save visit');
    } finally {
      setSaving(false);
    }
  };

  const patientStatus = Number(form.PatientStatus);
  const showOutcomeDate =
    Number.isFinite(patientStatus) && patientStatus >= 1 && patientStatus <= 5;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-tg-border/15 bg-tg-surface shadow-xs"
          aria-label="Back"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold">
            {isEdit ? 'កែប្រែការពិនិត្យ' : 'ការពិនិត្យថ្មី'}
          </div>
          <div className="truncate text-[10px] text-tg-text-hint">
            #{textValue(form.ClinicID) || clinicId}
            {form.DatVisit ? ` · ${inputDate(form.DatVisit)}` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || loading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-tg-blue px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          រក្សាទុក
        </button>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-hide">
          {PAGES.map((page, idx) => {
            const open = openPages.has(page.id);
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => goToPage(page.id)}
                className={`shrink-0 rounded-full border px-3 py-1 text-[10px] font-semibold transition-colors ${
                  open
                    ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                    : 'border-tg-border/15 bg-tg-surface text-tg-text-hint'
                }`}
              >
                {idx + 1}. {page.short}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={toggleAll}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-tg-border/15 bg-tg-surface text-tg-text-hint"
          aria-label={allOpen ? 'Collapse all' : 'Expand all'}
        >
          <ChevronsUpDown className="h-3 w-3" />
        </button>
      </div>

      {error && <PreartErrorNotice message={error} />}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-[72px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div ref={(el) => { pageRefs.current.visit = el; }} className="scroll-mt-2">
            <PreartFormSection
              title="១. ព័ត៌មានការពិនិត្យ"
              subtitle="រោគសញ្ញា សញ្ញាជីវិត និងការវាយតម្លៃ"
              badge="1/2"
              open={openPages.has('visit')}
              onToggle={() => togglePage('visit')}
            >
              <PreartFormGroup title="ព័ត៌មានអ្នកជំងឺ">
                <div className="grid grid-cols-2 gap-1.5">
                  <PreartTextField label="លេខកូដអ្នកជំងឺ" value={form.ClinicID} disabled />
                  <PreartTextField
                    label="លេខ ART"
                    value={form.ARTnum}
                    onChange={(v) => set('ARTnum', v)}
                  />
                  <PreartTextField
                    label="ថ្ងៃពិនិត្យ"
                    type="date"
                    value={inputDate(form.DatVisit)}
                    onChange={(v) => set('DatVisit', v)}
                  />
                </div>
                <PreartChoice
                  label="ប្រភេទពិនិត្យ"
                  cols={3}
                  options={[
                    { id: 1, label: 'មុនពេលណាត់' },
                    { id: 2, label: 'ទាន់ពេល' },
                    { id: 3, label: 'យឺតពេល' },
                  ]}
                  value={form.TypeVisit}
                  onChange={(v) => set('TypeVisit', v)}
                />
                <PreartChoice
                  label="ស្ថានភាពមានផ្ទៃពោះ"
                  options={[
                    { id: 0, label: 'ទេ' },
                    { id: 1, label: 'មាន' },
                  ]}
                  value={form.PregStatus}
                  onChange={(v) => set('PregStatus', v)}
                />
                <PreartChoice
                  label="ស្ថានភាពស្ត្រី"
                  options={[
                    { id: 0, label: 'ធម្មតា' },
                    { id: 1, label: 'បំបៅដោះកូន' },
                  ]}
                  value={form.Womenstatus}
                  onChange={(v) => set('Womenstatus', v)}
                />
              </PreartFormGroup>

              <PreartFormGroup title="សញ្ញាជីវិត និងរង្វាស់រាងកាយ">
                <div className="grid grid-cols-2 gap-1.5">
                  <PreartTextField
                    label="ទម្ងន់ (គក)"
                    type="number"
                    inputMode="decimal"
                    value={form.Weight}
                    onChange={(v) => set('Weight', v)}
                  />
                  <PreartTextField
                    label="កម្ពស់ (សម)"
                    type="number"
                    inputMode="decimal"
                    value={form.Height}
                    onChange={(v) => set('Height', v)}
                  />
                  <PreartTextField
                    label="កម្តៅ (°C)"
                    type="number"
                    inputMode="decimal"
                    value={form.Temp}
                    onChange={(v) => set('Temp', v)}
                  />
                  <PreartTextField
                    label="ចង្វាក់បេះដូង"
                    type="number"
                    inputMode="numeric"
                    value={form.Pulse}
                    onChange={(v) => set('Pulse', v)}
                  />
                  <PreartTextField
                    label="សម្ពាធឈាម"
                    value={form.Blood}
                    placeholder="120/80"
                    onChange={(v) => set('Blood', v)}
                  />
                </div>
              </PreartFormGroup>

              <PreartFormGroup title="ការផ្តល់ប្រឹក្សា និងផែនការគ្រួសារ">
                <PreartYesNoList
                  items={COUNSELING.map((c) => ({ key: c.key, label: c.label }))}
                  values={form}
                  trueValue="True"
                  falseValue="False"
                  onChange={(key, value) => set(key, value)}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <PreartTextField
                    label="ស្រោមអនាម័យ"
                    value={form.CMCondom}
                    onChange={(v) => set('CMCondom', v)}
                  />
                  <PreartTextField
                    label="CoC"
                    value={form.CoC}
                    onChange={(v) => set('CoC', v)}
                  />
                  <PreartTextField
                    label="PoC"
                    value={form.Poc}
                    onChange={(v) => set('Poc', v)}
                  />
                  <PreartTextField
                    label="ថ្នាំចាក់"
                    value={form.CMVaccine}
                    onChange={(v) => set('CMVaccine', v)}
                  />
                </div>
              </PreartFormGroup>

              <PreartFormGroup title="ការពិនិត្យរោគសញ្ញា">
                <PreartYesNoList
                  items={SYMPTOMS}
                  values={form}
                  trueValue="True"
                  falseValue="False"
                  onChange={(key, value) => set(key, value)}
                />
              </PreartFormGroup>

              <PreartFormGroup title="ការសម្រាកពេទ្យ">
                <PreartChoice
                  label="បានសម្រាកពេទ្យ?"
                  options={[
                    { id: 'True', label: 'បាទ/ចាស' },
                    { id: 'False', label: 'ទេ' },
                  ]}
                  value={form.Hospital}
                  onChange={(v) => set('Hospital', v)}
                />
                {form.Hospital === 'True' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <PreartTextField
                      label="ចំនួនប៉ុន្មានដង?"
                      value={form.NumHospital}
                      onChange={(v) => set('NumHospital', v)}
                    />
                    <PreartTextField
                      label="មូលហេតុ"
                      value={form.ReasonHospital}
                      onChange={(v) => set('ReasonHospital', v)}
                    />
                  </div>
                )}
              </PreartFormGroup>

              <PreartFormGroup title="ការប្រើប្រាស់ថ្នាំ ARV">
                <PreartChoice
                  label="ភ្លេចលេបថ្នាំ ARV"
                  options={[
                    { id: 1, label: 'មាន' },
                    { id: 0, label: 'គ្មាន' },
                  ]}
                  value={form.MissARV}
                  onChange={(v) => set('MissARV', v)}
                />
                {Number(form.MissARV) === 1 && (
                  <PreartTextField
                    label="ចំនួនប៉ុន្មានដង?"
                    value={form.MissTime}
                    onChange={(v) => set('MissTime', v)}
                  />
                )}
              </PreartFormGroup>

              <PreartFormGroup title="ការវាយតម្លៃ">
                <PreartChoice
                  label="ស្ថានភាពអ្នកជំងឺ"
                  cols={3}
                  options={[
                    { id: 0, label: 'ធ្វើការបាន' },
                    { id: 1, label: 'ដើរបាន' },
                    { id: 2, label: 'ដេកលើគ្រែ' },
                  ]}
                  value={form.Function}
                  onChange={(v) => set('Function', v)}
                />
                <PreartChoice
                  label="ចំណាត់ថ្នាក់តាមជំងឺ (WHO)"
                  options={[
                    { id: 1, label: 'ដំណាក់កាលទី១' },
                    { id: 2, label: 'ដំណាក់កាលទី២' },
                    { id: 3, label: 'ដំណាក់កាលទី៣' },
                    { id: 4, label: 'ដំណាក់កាលទី៤' },
                  ]}
                  value={form.WHO}
                  onChange={(v) => set('WHO', v)}
                />
                <PreartChoice
                  label="លក្ខខណ្ឌចាប់ផ្តើម ARV"
                  options={[
                    { id: 1, label: 'CD4 < 350' },
                    { id: 3, label: 'គូស្នេហ៍' },
                    { id: 5, label: 'មានផ្ទៃពោះ' },
                    { id: 6, label: 'របេង' },
                  ]}
                  value={form.Eligible}
                  onChange={(v) => set('Eligible', v)}
                />
                <PreartChoice
                  label="ស្ថានភាពរបេង"
                  cols={3}
                  options={[
                    { id: 1, label: 'សង្ស័យ' },
                    { id: 2, label: 'មិនមានរោគសញ្ញា' },
                    { id: 3, label: 'កំពុងព្យាបាល' },
                  ]}
                  value={form.TB}
                  onChange={(v) => set('TB', v)}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <PreartChoice
                    label="ប្រភេទរបេង"
                    options={[
                      { id: 0, label: 'សួត' },
                      { id: 1, label: 'ក្រៅសួត' },
                    ]}
                    value={form.TypeTB}
                    onChange={(v) => set('TypeTB', v)}
                  />
                  <PreartChoice
                    label="លេខរបេង"
                    options={[
                      { id: 0, label: 'ប្រភេទទី១' },
                      { id: 1, label: 'ប្រភេទទី២' },
                    ]}
                    value={form.TBtreat}
                    onChange={(v) => set('TBtreat', v)}
                  />
                </div>
                <PreartTextField
                  label="ថ្ងៃចាប់ផ្តើមថ្នាំរបេង"
                  type="date"
                  value={inputDate(form.DaTBtreat)}
                  onChange={(v) => set('DaTBtreat', v)}
                />
              </PreartFormGroup>
            </PreartFormSection>
          </div>

          <div ref={(el) => { pageRefs.current.plan = el; }} className="scroll-mt-2">
            <PreartFormSection
              title="២. ផែនការការព្យាបាល"
              subtitle="ថ្នាំ លទ្ធផលតេស្ត និងស្ថានភាព"
              badge="2/2"
              open={openPages.has('plan')}
              onToggle={() => togglePage('plan')}
            >
              <PreartFormGroup title="ការវាយតម្លៃ និងរបបថ្នាំ">
                <PreartChoice
                  label="របបថ្នាំ ARV"
                  cols={3}
                  options={[
                    { id: 0, label: 'ខ្សែទី១' },
                    { id: 1, label: 'ខ្សែទី២' },
                    { id: 2, label: 'ខ្សែទី៣' },
                  ]}
                  value={form.ARVreg}
                  onChange={(v) => set('ARVreg', v)}
                />
                <PreartChoice
                  label="លទ្ធផល TPT"
                  options={[
                    { id: 0, label: 'បញ្ចប់' },
                    { id: 1, label: 'បោះបង់' },
                    { id: 2, label: 'របេង' },
                    { id: 3, label: 'ឈប់ដោយផលរំខាន' },
                  ]}
                  value={form.TPTout}
                  onChange={(v) => set('TPTout', v)}
                />
                <PreartChoice
                  label="លទ្ធផលរបេង"
                  options={[
                    { id: 0, label: 'ជាសះស្បើយ' },
                    { id: 1, label: 'ឈប់' },
                    { id: 2, label: 'បរាជ័យ' },
                    { id: 3, label: 'បោះបង់' },
                    { id: 4, label: 'មិនវាយតម្លៃ' },
                  ]}
                  value={form.TBout}
                  onChange={(v) => set('TBout', v)}
                />
                <PreartChoice
                  label="តេស្តបញ្ជាក់ HIV មុន ART"
                  options={[
                    { id: 'True', label: 'បាទ/ចាស' },
                    { id: 'False', label: 'ទេ' },
                  ]}
                  value={form.TestHIV}
                  onChange={(v) => set('TestHIV', v)}
                />
                <PreartChoice
                  label="លទ្ធផលតេស្តបញ្ជាក់"
                  options={[
                    { id: 0, label: 'វិជ្ជមាន' },
                    { id: 1, label: 'អវិជ្ជមាន' },
                  ]}
                  value={form.ResultHIV}
                  onChange={(v) => set('ResultHIV', v)}
                />
                <PreartChoice
                  label="វេជ្ជបញ្ជា CD4"
                  options={[
                    { id: 0, label: 'បាទ/ចាស' },
                    { id: 1, label: 'ទេ' },
                  ]}
                  value={form.ReCD4}
                  onChange={(v) => set('ReCD4', v)}
                />
                <PreartChoice
                  label="វេជ្ជបញ្ជា Viral Load"
                  options={[
                    { id: 0, label: 'បាទ/ចាស' },
                    { id: 1, label: 'ទេ' },
                  ]}
                  value={form.ReVL}
                  onChange={(v) => set('ReVL', v)}
                />
                <PreartChoice
                  label="វេជ្ជបញ្ជា HCV"
                  options={[
                    { id: 0, label: 'បាទ/ចាស' },
                    { id: 1, label: 'ទេ' },
                  ]}
                  value={form.ReHCV}
                  onChange={(v) => set('ReHCV', v)}
                />
                <PreartChoice
                  label="តេស្ត CrAG"
                  options={[
                    { id: 'True', label: 'បាទ/ចាស' },
                    { id: 'False', label: 'ទេ' },
                  ]}
                  value={form.CrAG}
                  onChange={(v) => set('CrAG', v)}
                />
                <PreartChoice
                  label="លទ្ធផល CrAG"
                  options={[
                    { id: 0, label: 'វិជ្ជមាន' },
                    { id: 1, label: 'អវិជ្ជមាន' },
                  ]}
                  value={form.CrAGResult}
                  onChange={(v) => set('CrAGResult', v)}
                />
                <PreartChoice
                  label="VL Detectable"
                  options={[
                    { id: 0, label: 'ទេ' },
                    { id: 1, label: 'លើកទី១' },
                    { id: 2, label: 'លើកទី២' },
                    { id: 3, label: 'លើកទី៣' },
                  ]}
                  value={form.VLDetectable}
                  onChange={(v) => set('VLDetectable', v)}
                />
              </PreartFormGroup>

              <PreartFormGroup title="ផលរំខាននៃថ្នាំ">
                <PreartYesNoList
                  items={SIDE_EFFECTS}
                  values={form}
                  trueValue="True"
                  falseValue="False"
                  onChange={(key, value) => set(key, value)}
                />
              </PreartFormGroup>

              <PreartFormGroup title="វេជ្ជបញ្ជា">
                <PreartDrugEditor
                  title="ថ្នាំ ARV"
                  drugs={Array.isArray(form.arvDrugs) ? form.arvDrugs : []}
                  onChange={(rows) => setDrugs('arvDrugs', rows)}
                  drugOptions={drugOptions}
                />
                <PreartDrugEditor
                  title="ថ្នាំរបេង"
                  drugs={Array.isArray(form.tbDrugs) ? form.tbDrugs : []}
                  onChange={(rows) => setDrugs('tbDrugs', rows)}
                  drugOptions={drugOptions}
                />
                <PreartDrugEditor
                  title="ថ្នាំ OI ផ្សេងៗ"
                  drugs={Array.isArray(form.oiDrugs) ? form.oiDrugs : []}
                  onChange={(rows) => setDrugs('oiDrugs', rows)}
                  drugOptions={drugOptions}
                />
              </PreartFormGroup>

              <PreartFormGroup title="ស្ថានភាពអ្នកជំងឺ">
                <PreartChoice
                  label="ស្ថានភាព"
                  options={[
                    { id: 1, label: 'ស្លាប់' },
                    { id: 2, label: 'បាត់បង់ការតាមដាន' },
                    { id: 3, label: 'បញ្ជូនចេញ' },
                    { id: 4, label: 'ឈប់ព្យាបាល' },
                    { id: 5, label: 'ផ្សេងៗ' },
                  ]}
                  value={form.PatientStatus}
                  onChange={(v) => set('PatientStatus', v)}
                />
                {patientStatus === 1 && (
                  <div className="space-y-2.5">
                    <PreartChoice
                      label="ទីកន្លែងស្លាប់"
                      cols={3}
                      options={[
                        { id: 1, label: 'មន្ទីរពេទ្យ' },
                        { id: 2, label: 'ផ្ទះ' },
                        { id: 3, label: 'ផ្សេងៗ' },
                      ]}
                      value={form.PlaceDead}
                      onChange={(v) => set('PlaceDead', v)}
                    />
                    <PreartChoice
                      label="ប្រភេទមូលហេតុ"
                      cols={3}
                      options={[
                        { id: 1, label: 'ទាក់ទងនឹងមេរោគអេដស៍' },
                        { id: 2, label: 'មិនទាក់ទងនឹងមេរោគអេដស៍' },
                        { id: 3, label: 'មិនដឹង' },
                      ]}
                      value={form.CauseDeathType}
                      onChange={(v) => set('CauseDeathType', v)}
                    />
                    <PreartTextField
                      label="មូលហេតុស្លាប់"
                      value={form.CauseDeath}
                      onChange={(v) => set('CauseDeath', v)}
                    />
                  </div>
                )}
                {patientStatus === 3 && (
                  <PreartTextField
                    label="បញ្ជូនទៅ"
                    value={form.TransferOut}
                    onChange={(v) => set('TransferOut', v)}
                  />
                )}
                {showOutcomeDate && (
                  <PreartTextField
                    label="កាលបរិច្ឆេទ"
                    type="date"
                    value={inputDate(form.OutcomeDate)}
                    onChange={(v) => set('OutcomeDate', v)}
                  />
                )}
              </PreartFormGroup>

              <PreartFormGroup title="ការណាត់ជួបលើកក្រោយ">
                <PreartTextField
                  label="ថ្ងៃត្រូវមកលើកក្រោយ"
                  type="date"
                  value={inputDate(form.DaApp)}
                  onChange={(v) => set('DaApp', v)}
                />
              </PreartFormGroup>
            </PreartFormSection>
          </div>
        </div>
      )}

      {!loading && (
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-tg-blue py-3 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          រក្សាទុកការពិនិត្យ
        </button>
      )}
    </div>
  );
}
