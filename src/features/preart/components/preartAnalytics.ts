import type { PreartPeriod } from './PreartPeriodPickerModal';

export type AnalyticsRow = Record<string, any>;

export type SexFilter = 'all' | 'male' | 'female';
export type AgeFilter = 'all' | '0_14' | 'over_14';

export function rowsOf(res: any): AnalyticsRow[] {
  const raw = Array.isArray(res) ? res : res?.data ?? res?.rows ?? res?.results;
  return Array.isArray(raw) ? raw : [];
}

export function rowLabel(row: AnalyticsRow): string {
  return String(row?.Indicator ?? row?.indicator ?? '');
}

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function cellSum(row: AnalyticsRow, sex: SexFilter = 'all', age: AgeFilter = 'all'): number {
  const m014 = toNumber(row?.Male_0_14);
  const f014 = toNumber(row?.Female_0_14);
  const mOver = toNumber(row?.Male_over_14);
  const fOver = toNumber(row?.Female_over_14);

  const includeYoung = age === 'all' || age === '0_14';
  const includeOver = age === 'all' || age === 'over_14';
  const includeMale = sex === 'all' || sex === 'male';
  const includeFemale = sex === 'all' || sex === 'female';

  let total = 0;
  if (includeYoung && includeMale) total += m014;
  if (includeYoung && includeFemale) total += f014;
  if (includeOver && includeMale) total += mOver;
  if (includeOver && includeFemale) total += fOver;

  if (sex === 'all' && age === 'all') {
    const reported = toNumber(row?.TOTAL);
    if (reported !== 0) return reported;
  }
  return total;
}

export function sumByPrefix(
  rows: AnalyticsRow[],
  prefix: string,
  sex: SexFilter = 'all',
  age: AgeFilter = 'all'
): number {
  const p = prefix.toLowerCase();
  return rows.reduce(
    (acc, row) => (rowLabel(row).toLowerCase().startsWith(p) ? acc + cellSum(row, sex, age) : acc),
    0
  );
}

export interface DashboardKpis {
  active: number;
  activeMale: number;
  activeFemale: number;
  enrolled: number;
  initiated: number;
  sameDay: number;
  mmd: number;
  tld: number;
  vlEligible: number;
  vlTested: number;
  vlSuppressed: number;
}

export function extractKpis(rows: AnalyticsRow[]): DashboardKpis {
  return {
    active: sumByPrefix(rows, '11. active art'),
    activeMale: sumByPrefix(rows, '11. active art', 'male'),
    activeFemale: sumByPrefix(rows, '11. active art', 'female'),
    enrolled: sumByPrefix(rows, '3. newly enrolled'),
    initiated: sumByPrefix(rows, '5. newly initiated'),
    sameDay: sumByPrefix(rows, '5.1.1. new art started: same day'),
    mmd: sumByPrefix(rows, '11.2. mmd'),
    tld: sumByPrefix(rows, '11.3. tld'),
    vlEligible: sumByPrefix(rows, '11.6. eligible for vl test'),
    vlTested: sumByPrefix(rows, '11.7. vl tested'),
    vlSuppressed: sumByPrefix(rows, '11.8. vl suppression'),
  };
}

export function ratio(part: number, whole: number): number {
  return whole > 0 ? (part / whole) * 100 : 0;
}

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export interface PeriodQuery {
  periodType: 'quarter' | 'month' | 'year';
  year: number;
  quarter?: number;
  month?: number;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function periodToQuery(period: PreartPeriod): PeriodQuery {
  const label = period.values?.[0] || '';

  if (period.type === 'quarter') {
    const m = /Q([1-4])\s+(\d{4})/i.exec(label);
    if (m) return { periodType: 'quarter', year: Number(m[2]), quarter: Number(m[1]) };
  }
  if (period.type === 'month') {
    const m = /([A-Za-z]{3})\w*\s+(\d{4})/.exec(label);
    if (m) {
      const month = MONTH_INDEX[m[1].toLowerCase()];
      if (month) return { periodType: 'month', year: Number(m[2]), month };
    }
  }
  if (period.type === 'year' && /^\d{4}$/.test(label)) {
    return { periodType: 'year', year: Number(label) };
  }
  return { periodType: 'year', year: period.year };
}

export function shiftPeriod(query: PeriodQuery, delta: number): PeriodQuery {
  if (query.periodType === 'quarter') {
    let q = (query.quarter || 1) + delta;
    let y = query.year;
    while (q > 4) { q -= 4; y += 1; }
    while (q < 1) { q += 4; y -= 1; }
    return { periodType: 'quarter', year: y, quarter: q };
  }
  if (query.periodType === 'month') {
    let m = (query.month || 1) + delta;
    let y = query.year;
    while (m > 12) { m -= 12; y += 1; }
    while (m < 1) { m += 12; y -= 1; }
    return { periodType: 'month', year: y, month: m };
  }
  return { periodType: 'year', year: query.year + delta };
}

export function periodShortLabel(query: PeriodQuery): string {
  if (query.periodType === 'quarter') return `Q${query.quarter || 1} ${query.year}`;
  if (query.periodType === 'month') {
    const name = Object.keys(MONTH_INDEX).find((k) => MONTH_INDEX[k] === query.month) || '';
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${query.year}`;
  }
  return String(query.year);
}

export function periodDisplayLabel(period: PreartPeriod): string {
  return period.values?.[0] || periodShortLabel(periodToQuery(period));
}

export function previousQuarters(query: PeriodQuery, count: number): PeriodQuery[] {
  const list: PeriodQuery[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    list.push(shiftPeriod(query, -i));
  }
  return list;
}
