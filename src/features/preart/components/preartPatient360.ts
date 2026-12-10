export type P360Program = '' | 'adult' | 'child' | 'infant';

export interface P360Filters {
  q: string;
  program: P360Program;
  sex: '' | '0' | '1';
  status: '' | '0' | '1' | '3';
  province: string;
  sortBy: 'firstVisit' | 'clinicId';
  sortDir: 'asc' | 'desc';
}

export const P360_FILTERS_EMPTY: P360Filters = {
  q: '',
  program: '',
  sex: '',
  status: '',
  province: '',
  sortBy: 'firstVisit',
  sortDir: 'desc',
};

export const P360_STATUS_LABELS: Record<string, string> = {
  '0': 'បោះបង់',
  '1': 'ស្លាប់',
  '3': 'ផ្ទេរចេញ',
};

export const P360_PROGRAM_OPTIONS: { id: P360Program; label: string }[] = [
  { id: '', label: 'ទាំងអស់' },
  { id: 'adult', label: 'មនុស្សពេញវ័យ' },
  { id: 'child', label: 'កុមារ' },
  { id: 'infant', label: 'ទារក' },
];

export function countActiveP360Filters(filters: P360Filters): number {
  let n = 0;
  if (filters.program) n += 1;
  if (filters.sex) n += 1;
  if (filters.status) n += 1;
  if (filters.province.trim()) n += 1;
  return n;
}

export function formatDateValue(value: unknown): string {
  if (value == null || value === '') return '—';
  const s = String(value);
  if (s.startsWith('1900-01-01')) return '—';
  return s.length >= 10 ? s.slice(0, 10) : s;
}

export function ageFromDob(dob: unknown): string {
  const s = formatDateValue(dob);
  if (s === '—') return '—';
  const born = new Date(`${s}T00:00:00`);
  if (Number.isNaN(born.getTime())) return '—';
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  const beforeBirthday =
    now.getMonth() < born.getMonth() ||
    (now.getMonth() === born.getMonth() && now.getDate() < born.getDate());
  if (beforeBirthday) age -= 1;
  if (age < 0 || age > 130) return '—';
  return `${age} ឆ្នាំ`;
}

export function patientStatusLabel(item: any): string {
  const code = item?.patientStatus;
  if (code == null || code === '' || Number(code) === -1) {
    return item?.patientStatusLabel || 'សកម្ម';
  }
  return P360_STATUS_LABELS[String(code)] || item?.patientStatusLabel || 'សកម្ម';
}

export function sexLabel(item: any): string {
  if (item?.sexLabel) return String(item.sexLabel);
  const code = item?.sex;
  if (code === 0 || code === '0') return 'ស្រី';
  if (code === 1 || code === '1') return 'ប្រុស';
  return '—';
}

export function formatSortLabel(filters: P360Filters): string {
  if (filters.sortBy === 'clinicId') {
    return `លេខកូដ ${filters.sortDir === 'asc' ? '↑' : '↓'}`;
  }
  return `កាលបរិច្ឆេទ ${filters.sortDir === 'asc' ? '↑' : '↓'}`;
}

const DRUG_GROUPS: { key: string; label: string }[] = [
  { key: 'arvDrugs', label: 'ARV' },
  { key: 'tptDrugs', label: 'TPT' },
  { key: 'tbDrugs', label: 'TB' },
  { key: 'oiDrugs', label: 'OI' },
  { key: 'arvTreatHistory', label: 'ARV History' },
];

export interface DrugEntry {
  group: string;
  name: string;
  dose: string;
  date: string;
  status: string;
}

export function flattenDrugs(block: any): DrugEntry[] {
  const entries: DrugEntry[] = [];
  for (const group of DRUG_GROUPS) {
    const list = block?.[group.key];
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      entries.push({
        group: group.label,
        name: String(row?.DrugName || row?.ARVname || row?.Name || row?.Drug || '—'),
        dose: String(row?.Dose || row?.ArvDose || row?.dose || ''),
        date: formatDateValue(row?.Da || row?.DaStart || row?.DatVisit || row?.StartDate),
        status: String(row?.Status_label || row?.statusLabel || ''),
      });
    }
  }
  return entries;
}

export function mergeProfileSection(prev: any, res: any, program: string): any {
  if (!prev) return res;
  const prevBlock = prev?.sections?.[program] || {};
  const nextBlock = res?.sections?.[program] || {};
  return {
    ...prev,
    summary: res?.summary || prev.summary,
    clinical: res?.clinical || prev.clinical,
    countsByProgram: res?.countsByProgram || prev.countsByProgram,
    programs: res?.programs || prev.programs,
    sections: {
      ...prev.sections,
      [program]: {
        ...prevBlock,
        ...nextBlock,
        registration: nextBlock.registration || prevBlock.registration,
      },
    },
    timeline: res?.timeline?.length ? res.timeline : prev?.timeline,
    timelineAll: res?.timelineAll?.length ? res.timelineAll : prev?.timelineAll,
  };
}
