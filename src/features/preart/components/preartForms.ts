export interface PreartFormOption {
  id: string | number;
  label: string;
}

export const YES_NO_TRUE = 'True';
export const YES_NO_FALSE = 'False';
export const YES_NO_YES = 'Yes';
export const YES_NO_NO = 'No';

export const FREQ_OPTIONS: { value: string; label: string }[] = [
  { value: 'qd', label: '1 ដង/ថ្ងៃ (qd)' },
  { value: 'bid', label: '2 ដង/ថ្ងៃ (bid)' },
  { value: 'tid', label: '3 ដង/ថ្ងៃ (tid)' },
  { value: 'qid', label: '4 ដង/ថ្ងៃ (qid)' },
  { value: 'other', label: 'ផ្សេងៗ' },
];

export const DRUG_FORM_OPTIONS: { value: string; label: string }[] = [
  { value: 'tab', label: 'គ្រាប់' },
  { value: 'cap', label: 'គ្រាប់' },
  { value: 'liquid', label: 'ទឹក' },
  { value: 'inj', label: 'ចាក់' },
];

export const DRUG_STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: 'ចាប់ផ្តើម' },
  { value: '1', label: 'បញ្ឈប់' },
  { value: '2', label: 'បន្ត' },
];

export interface PreartDrugRow {
  _id?: string;
  DrugName?: string;
  Dose?: string;
  Quantity?: string;
  Freq?: string;
  Form?: string;
  Status?: string | number;
  Da?: string;
  Reason?: string;
  [key: string]: unknown;
}

export function newDrugRow(): PreartDrugRow {
  return {
    _id: Math.random().toString(36).slice(2, 9),
    DrugName: '',
    Dose: '',
    Quantity: '',
    Freq: 'qd',
    Form: 'tab',
    Status: '0',
    Da: new Date().toISOString().slice(0, 10),
    Reason: '',
  };
}

export function drugRowKey(row: PreartDrugRow, index: number): string {
  return String(row?._id || row?.ID || row?.id || `row-${index}`);
}

export function stripDrugIds(rows: PreartDrugRow[]): PreartDrugRow[] {
  return rows.map((row) => {
    const rest = { ...row };
    delete rest._id;
    return rest;
  });
}

export function inputDate(value: unknown): string {
  const s = String(value ?? '');
  if (!s || s.startsWith('1900')) return '';
  return s.slice(0, 10);
}

export function textValue(value: unknown): string {
  if (value == null) return '';
  if (value === -1) return '';
  return String(value);
}

export function drugsForVisit(block: any, vid: string | number): {
  arvDrugs: PreartDrugRow[];
  tbDrugs: PreartDrugRow[];
  oiDrugs: PreartDrugRow[];
} {
  const pick = (key: string) => {
    const list = block?.[key];
    if (!Array.isArray(list) || vid === 'new') return [];
    return list.filter((row) => String(row?.Vid) === String(vid)) as PreartDrugRow[];
  };
  return {
    arvDrugs: pick('arvDrugs'),
    tbDrugs: pick('tbDrugs'),
    oiDrugs: pick('oiDrugs'),
  };
}

export const FORM_UNDER_DEVELOPMENT = 'ទម្រង់សម្រាប់កម្មវិធីនេះកំពុងអភិវឌ្ឍន៍';

export function scrollPreartToTop() {
  document.querySelectorAll('main').forEach((el) => {
    el.scrollTop = 0;
  });
}
