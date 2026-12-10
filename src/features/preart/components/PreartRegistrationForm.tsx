import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronsUpDown, Loader2, Save } from 'lucide-react';
import { patient360Service } from '../services/preartServices';
import { PreartErrorNotice } from './PreartErrorNotice';
import {
  PreartChoice,
  PreartFormGroup,
  PreartFormSection,
  PreartTextField,
  PreartYesNoList,
} from './PreartFormControls';
import { inputDate, textValue } from './preartForms';

interface Props {
  siteCode: string;
  clinicId: string;
  onBack: () => void;
  onSaved: (clinicId: string) => void;
}

interface ProvinceOption {
  province_en: string;
  province_kh: string;
}

const YES_NO_ITEMS = [
  { key: 'Diabete', label: 'ជំងឺទឹកនោមផ្អែម' },
  { key: 'Hyper', label: 'ជំងឺលើសឈាម' },
  { key: 'Abnormal', label: 'លើសឬខ្វះជាតិលីពីត/ខ្លាញ់' },
  { key: 'Renal', label: 'ជំងឺខ្សោយតម្រងនោម' },
  { key: 'Anemia', label: 'ស្លេកស្លាំង' },
  { key: 'Liver', label: 'ជំងឺថ្លើម' },
  { key: 'HepBC', label: 'រលាកថ្លើមប្រភេទ B ឬ C' },
  { key: 'MedOther', label: 'ប្រវត្តិព្យាបាលជំងឺផ្សេងៗ' },
];

const PAGES = [
  { id: 'admin', title: 'ព័ត៌មានរដ្ឋបាល', short: 'រដ្ឋបាល' },
  { id: 'clinical', title: 'ព័ត៌មានគ្លីនិក', short: 'គ្លីនិក' },
  { id: 'tb', title: 'ប្រវត្តិជំងឺរបេង', short: 'របេង' },
  { id: 'history', title: 'ប្រវត្តិជំងឺ & អាឡែហ្ស៊ី', short: 'ប្រវត្តិ' },
];

export default function PreartRegistrationForm({ siteCode, clinicId, onBack, onSaved }: Props) {
  const isEdit = clinicId !== 'new';
  const [form, setForm] = useState<Record<string, any>>({
    ClinicID: isEdit ? clinicId : '',
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
  const [openPages, setOpenPages] = useState<Set<string>>(() => new Set(['admin']));
  const pageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    let cancelled = false;
    patient360Service
      .getProvinces(siteCode)
      .then((res: any) => {
        if (cancelled) return;
        setProvinces(Array.isArray(res?.provinces) ? res.provinces : []);
      })
      .catch(() => {
        if (!cancelled) setProvinces([]);
      });
    return () => {
      cancelled = true;
    };
  }, [siteCode]);

  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    setLoading(true);
    patient360Service
      .getDetail({ siteCode, clinicId, program: 'adult', tab: 'summary' })
      .then((res: any) => {
        if (cancelled) return;
        const registration = res?.sections?.adult?.registration;
        if (registration) {
          setForm((prev) => ({ ...prev, ...registration }));
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Failed to load registration');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [siteCode, clinicId, isEdit]);

  const provinceOptions = useMemo(() => {
    const list = provinces.map((p) => ({
      value: p.province_en,
      label: p.province_kh || p.province_en,
    }));
    const current = textValue(form.Province);
    if (current && !list.some((p) => p.value === current)) {
      list.unshift({ value: current, label: current });
    }
    return list;
  }, [provinces, form.Province]);

  const set = (key: string, value: unknown) => {
    setForm((prev) => ({ ...prev, [key]: value }));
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
      const payload = { ...form };
      const res: any = isEdit
        ? await patient360Service.updateRegistration(clinicId, siteCode, payload)
        : await patient360Service.createRegistration(siteCode, payload);
      onSaved(String(res?.clinicId || payload.ClinicID || clinicId));
    } catch (err: any) {
      setError(err?.message || 'Failed to save registration');
    } finally {
      setSaving(false);
    }
  };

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
            {isEdit ? 'កែប្រែការចុះឈ្មោះ' : 'ចុះឈ្មោះអ្នកជំងឺថ្មី'}
          </div>
          <div className="truncate text-[10px] text-tg-text-hint">
            {textValue(form.ClinicID) ? `#${textValue(form.ClinicID)}` : 'មនុស្សពេញវ័យ'}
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
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[72px] animate-pulse rounded-2xl border border-tg-border/10 bg-tg-surface"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div ref={(el) => { pageRefs.current.admin = el; }} className="scroll-mt-2">
            <PreartFormSection
              title="១. ព័ត៌មានរដ្ឋបាល"
              subtitle="អត្តសញ្ញាណ និងប្រជាសាស្ត្រ"
              badge="1/4"
              open={openPages.has('admin')}
              onToggle={() => togglePage('admin')}
            >
              <PreartFormGroup title="ព័ត៌មានមូលដ្ឋាន">
                <div className="grid grid-cols-2 gap-1.5">
                  <PreartTextField
                    label="លេខកូដអ្នកជំងឺ"
                    value={form.ClinicID}
                    onChange={(v) => set('ClinicID', v)}
                    placeholder="ឧ. 0101-0001"
                    disabled={isEdit}
                  />
                  <PreartTextField
                    label="ថ្ងៃចុះឈ្មោះ"
                    type="date"
                    value={inputDate(form.DafirstVisit)}
                    onChange={(v) => set('DafirstVisit', v)}
                  />
                  <PreartTextField
                    label="លេខកូដចាស់"
                    value={form.LClinicID}
                    onChange={(v) => set('LClinicID', v)}
                  />
                  <PreartTextField
                    label="ថ្ងៃខែឆ្នាំកំណើត"
                    type="date"
                    value={inputDate(form.DaBirth)}
                    onChange={(v) => set('DaBirth', v)}
                  />
                  <PreartTextField
                    label="លេខកូដចាស់ Site"
                    value={form.SiteNameold}
                    onChange={(v) => set('SiteNameold', v)}
                  />
                  <PreartTextField
                    label="លេខកូដ ART Site"
                    value={form.SiteName}
                    onChange={(v) => set('SiteName', v)}
                  />
                  <PreartTextField
                    label="សញ្ជាតិ"
                    type="number"
                    inputMode="numeric"
                    value={form.Nationality}
                    onChange={(v) => set('Nationality', v === '' ? '' : Number(v))}
                  />
                  <label className="block rounded-xl border border-tg-border/15 bg-tg-bg/40 px-3 py-2">
                    <span className="block text-[10px] font-medium text-tg-text-hint">ខេត្ត</span>
                    <span className="relative mt-0.5 block">
                      <select
                        value={textValue(form.Province)}
                        onChange={(e) => set('Province', e.target.value)}
                        className="w-full appearance-none bg-transparent pr-5 text-[13px] font-semibold text-tg-text outline-none"
                      >
                        <option value="">ជ្រើសរើសខេត្ត</option>
                        {provinceOptions.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tg-text-hint" />
                    </span>
                  </label>
                </div>
              </PreartFormGroup>

              <PreartChoice
                label="ភេទ"
                options={[
                  { id: 0, label: 'ស្រី' },
                  { id: 1, label: 'ប្រុស' },
                ]}
                value={form.Sex}
                onChange={(v) => set('Sex', v)}
              />
              <PreartChoice
                label="ការអប់រំ"
                options={[
                  { id: 0, label: 'គ្មាន' },
                  { id: 1, label: 'បឋមសិក្សា' },
                  { id: 2, label: 'មធ្យមសិក្សា' },
                  { id: 3, label: 'ឧត្តមសិក្សា' },
                ]}
                value={form.Education}
                onChange={(v) => set('Education', v)}
              />
              <PreartFormGroup title="អក្ខរកម្ម">
                <PreartChoice
                  options={[
                    { id: 1, label: 'ចេះអាន' },
                    { id: 0, label: 'មិនចេះអាន' },
                  ]}
                  value={form.Rea}
                  onChange={(v) => set('Rea', v)}
                />
                <PreartChoice
                  options={[
                    { id: 1, label: 'ចេះសរសេរ' },
                    { id: 0, label: 'មិនចេះសរសេរ' },
                  ]}
                  value={form.Write}
                  onChange={(v) => set('Write', v)}
                />
              </PreartFormGroup>
              <PreartChoice
                label="ផ្លាស់ជាផ្លូវការមកពី"
                options={[
                  { id: 1, label: 'បាទ/ចាស' },
                  { id: 0, label: 'ទេ' },
                ]}
                value={form.OffIn}
                onChange={(v) => set('OffIn', v)}
              />
              <PreartChoice
                label="បញ្ជូនមកពី"
                options={[
                  { id: 0, label: 'មកដោយខ្លួនឯង' },
                  { id: 1, label: 'សហគមន៍' },
                  { id: 2, label: 'VCCT' },
                  { id: 3, label: 'PMTCT' },
                  { id: 4, label: 'កម្មវិធីរបេង' },
                  { id: 5, label: 'ធនាគារឈាម' },
                  { id: 6, label: 'ផ្សេងៗ' },
                ]}
                value={form.Referred}
                onChange={(v) => set('Referred', v)}
              />
              {Number(form.Referred) === 6 && (
                <PreartTextField
                  label="បញ្ជូនមកពីកន្លែងផ្សេងទៀត"
                  value={form.Orefferred}
                  onChange={(v) => set('Orefferred', v)}
                />
              )}
              <PreartChoice
                label="ប្រភេទនៃការបោះបង់ ហើយត្រឡប់មកវិញ"
                options={[
                  { id: 0, label: 'ក្នុងគ្លីនិក' },
                  { id: 1, label: 'ក្រៅគ្លីនិក' },
                ]}
                value={form.TypeofReturn}
                onChange={(v) => set('TypeofReturn', v)}
              />
            </PreartFormSection>
          </div>

          <div ref={(el) => { pageRefs.current.clinical = el; }} className="scroll-mt-2">
            <PreartFormSection
              title="២. ព័ត៌មានគ្លីនិក"
              subtitle="កូដសម្គាល់ និងប្រវត្តិ ARV"
              badge="2/4"
              open={openPages.has('clinical')}
              onToggle={() => togglePage('clinical')}
            >
              <PreartFormGroup title="ស្ថានភាពជំងឺ និងកូដសម្គាល់">
                <div className="grid grid-cols-2 gap-1.5">
                  <PreartTextField
                    label="ថ្ងៃធ្វើតេស្ត HIV"
                    type="date"
                    value={inputDate(form.DaHIV)}
                    onChange={(v) => set('DaHIV', v)}
                  />
                  <PreartTextField
                    label="លេខកូដ VCCT"
                    value={form.Vcctcode}
                    onChange={(v) => set('Vcctcode', v)}
                  />
                  <PreartTextField
                    label="លេខកូដអតិថិជន VCCT"
                    value={form.VcctID}
                    onChange={(v) => set('VcctID', v)}
                  />
                  <PreartTextField
                    label="លេខកូដសម្គាល់កុមារ"
                    value={form.PclinicID}
                    onChange={(v) => set('PclinicID', v)}
                  />
                </div>
              </PreartFormGroup>
              <PreartFormGroup title="ប្រវត្តិនៃការប្រើប្រាស់ថ្នាំ ARV">
                <div className="grid grid-cols-2 gap-1.5">
                  <PreartTextField
                    label="ថ្ងៃចាប់ផ្តើម ART"
                    type="date"
                    value={inputDate(form.DaART)}
                    onChange={(v) => set('DaART', v)}
                  />
                  <PreartTextField
                    label="លេខ ART"
                    value={form.Artnum}
                    onChange={(v) => set('Artnum', v)}
                  />
                </div>
                <PreartChoice
                  label="ប្រវត្តិនៃការប្រើប្រាស់ថ្នាំ ARV ពីមុន"
                  options={[
                    { id: 0, label: 'មាន' },
                    { id: 1, label: 'គ្មាន' },
                  ]}
                  value={form.ARVTreatHis}
                  onChange={(v) => set('ARVTreatHis', v)}
                />
              </PreartFormGroup>
            </PreartFormSection>
          </div>

          <div ref={(el) => { pageRefs.current.tb = el; }} className="scroll-mt-2">
            <PreartFormSection
              title="៣. ប្រវត្តិជំងឺរបេង"
              subtitle="ការព្យាបាលរបេង និង TPT"
              badge="3/4"
              open={openPages.has('tb')}
              onToggle={() => togglePage('tb')}
            >
              <PreartFormGroup title="ប្រវត្តិនៃជំងឺរបេងកន្លងមក">
                <PreartChoice
                  options={[
                    { id: 0, label: 'មាន' },
                    { id: 1, label: 'គ្មាន' },
                    { id: 2, label: 'មិនដឹង' },
                  ]}
                  value={form.TbPast}
                  onChange={(v) => set('TbPast', v)}
                />
              </PreartFormGroup>

              {Number(form.TbPast) === 0 && (
                <div className="space-y-3 rounded-xl border border-tg-border/15 bg-tg-bg/25 p-3">
                  <PreartChoice
                    label="ប្រភេទនៃជំងឺរបេង"
                    options={[
                      { id: 0, label: 'របេងសួត' },
                      { id: 1, label: 'របេងក្រៅសួត' },
                    ]}
                    value={form.TypeTB}
                    onChange={(v) => set('TypeTB', v)}
                  />
                  <PreartChoice
                    label="លទ្ធផលជំងឺរបេង"
                    options={[
                      { id: 0, label: 'វិជ្ជមាន' },
                      { id: 1, label: 'អវិជ្ជមាន' },
                    ]}
                    value={form.ResultTB}
                    onChange={(v) => set('ResultTB', v)}
                  />
                  <PreartTextField
                    label="ថ្ងៃខែឆ្នាំចាប់ផ្តើមឈឺរបេង"
                    type="date"
                    value={inputDate(form.Daonset)}
                    onChange={(v) => set('Daonset', v)}
                  />
                  <PreartChoice
                    label="ការព្យាបាលរបេង"
                    options={[
                      { id: 0, label: 'ប្រភេទទី១' },
                      { id: 1, label: 'ប្រភេទទី២' },
                      { id: 2, label: 'ប្រភេទទី៣' },
                      { id: 3, label: 'ប្រភេទទី៤' },
                      { id: 4, label: 'មិនដឹង' },
                    ]}
                    value={form.Tbtreat}
                    onChange={(v) => set('Tbtreat', v)}
                  />
                  <PreartTextField
                    label="ថ្ងៃខែព្យាបាលរបេង"
                    type="date"
                    value={inputDate(form.Datreat)}
                    onChange={(v) => set('Datreat', v)}
                  />
                  <PreartChoice
                    label="លទ្ធផលព្យាបាលរបេង"
                    options={[
                      { id: 0, label: 'កំពុងព្យាបាល' },
                      { id: 1, label: 'ជាសះស្បើយ' },
                      { id: 2, label: 'បញ្ចប់' },
                      { id: 3, label: 'បរាជ័យ' },
                      { id: 4, label: 'បោះបង់' },
                      { id: 5, label: 'មិនបានវាយតម្លៃ' },
                    ]}
                    value={form.ResultTreat}
                    onChange={(v) => set('ResultTreat', v)}
                  />
                  <PreartTextField
                    label="ថ្ងៃខែចេញលទ្ធផល"
                    type="date"
                    value={inputDate(form.DaResultTreat)}
                    onChange={(v) => set('DaResultTreat', v)}
                  />
                </div>
              )}

              <PreartFormGroup title="ការព្យាបាលបង្ការជំងឺរបេង (TPT)">
                <PreartChoice
                  options={[
                    { id: 0, label: 'គ្មាន' },
                    { id: 1, label: 'បានបញ្ចប់' },
                    { id: 2, label: 'កំពុងព្យាបាល' },
                  ]}
                  value={form.TPT}
                  onChange={(v) => set('TPT', v)}
                />
              </PreartFormGroup>

              {(Number(form.TPT) === 1 || Number(form.TPT) === 2) && (
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-tg-border/15 bg-tg-bg/25 p-3">
                  <PreartTextField
                    label="ឈ្មោះថ្នាំបង្ការរបេង"
                    value={form.TPTdrug}
                    onChange={(v) => set('TPTdrug', v)}
                  />
                  <PreartTextField
                    label="ថ្ងៃចាប់ផ្តើម TPT"
                    type="date"
                    value={inputDate(form.DaStartTPT)}
                    onChange={(v) => set('DaStartTPT', v)}
                  />
                  <PreartTextField
                    label="ថ្ងៃបញ្ចប់ TPT"
                    type="date"
                    value={inputDate(form.DaEndTPT)}
                    onChange={(v) => set('DaEndTPT', v)}
                  />
                </div>
              )}
            </PreartFormSection>
          </div>

          <div ref={(el) => { pageRefs.current.history = el; }} className="scroll-mt-2">
            <PreartFormSection
              title="៤. ប្រវត្តិជំងឺ & អាឡែហ្ស៊ី"
              subtitle="ជំងឺរ៉ាំរ៉ៃ និងប្រតិកម្មថ្នាំ"
              badge="4/4"
              open={openPages.has('history')}
              onToggle={() => togglePage('history')}
            >
              <PreartFormGroup title="ប្រវត្តិជំងឺ">
                <PreartYesNoList
                  items={YES_NO_ITEMS}
                  values={form}
                  trueValue="Yes"
                  falseValue="No"
                  onChange={(key, value) => set(key, value)}
                />
              </PreartFormGroup>
              <PreartFormGroup title="អាឡែហ្ស៊ី">
                <PreartChoice
                  options={[
                    { id: 0, label: 'មានអាឡែហ្ស៊ី' },
                    { id: 1, label: 'គ្មាន' },
                    { id: 2, label: 'មិនដឹង' },
                  ]}
                  value={form.Allergy}
                  onChange={(v) => set('Allergy', v)}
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
          រក្សាទុកការចុះឈ្មោះ
        </button>
      )}
    </div>
  );
}
