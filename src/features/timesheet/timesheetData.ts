export interface TimesheetEntry {
  loc: string;
  pd: '' | 'Y';
  act: string;
  just: string;
  /** Set when the user clears a calendar-prefilled day on purpose, so the schedule stops refilling it. */
  calOff?: boolean;
}

export interface DayInfo {
  iso: string;
  y: number;
  m: number;
  d: number;
  dow: number;
  wdShort: string;
  wdLong: string;
  weekend: boolean;
  holiday: string;
}

export interface MonthStats {
  days: DayInfo[];
  total: number;
  weekdays: number;
  expected: number;
  recordedWork: number;
  recordedDays: number;
  perDiem: number;
  flagged: string[];
}

export const TIMESHEET_YEAR = 2026;

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTH_SHEETS = [
  'January 26',
  'February 26',
  'March 2026',
  'April 2026',
  'May 2026',
  'June 2026',
  'July 2026',
  'August 2026',
  'September 2026',
  'October 2026',
  'November 2026',
  'December 2026',
];

const WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const HOLIDAYS: Record<string, string> = {
  '2026-01-01': "International New Year's Day",
  '2026-01-07': 'Victory Day Over Genocide Regime',
  '2026-03-08': "International Women's Day",
  '2026-04-14': 'Khmer New Year Day',
  '2026-04-15': 'Khmer New Year Day',
  '2026-04-16': 'Khmer New Year Day',
  '2026-05-01': 'International labour Day and Visak Bochea Day',
  '2026-05-05': 'Royal Plowing Ceremony',
  '2026-05-14': "King Norodom Sihamoni's Birthday",
  '2026-06-18': "Queen Monineath's Birthday",
  '2026-09-24': 'Constitutional Day',
  '2026-10-10': 'Pchum Ben Festival',
  '2026-10-11': 'Pchum Ben Festival',
  '2026-10-12': 'Pchum Ben Festival',
  '2026-10-15': "King Father's Commemoration Day",
  '2026-10-29': 'Coronation Day of King Sihamoni',
  '2026-11-09': 'National Independence Day',
  '2026-11-23': 'Water Festival',
  '2026-11-24': 'Water Festival',
  '2026-11-25': 'Water Festival',
  '2026-12-29': 'Peace Day in Cambodia',
};

export const STAFF = {
  submittedBy: 'Choel Sovandara',
  submittedRole: 'Data Management officer-Software Developer',
  certBy: 'Dr. Samreth Sovannarith',
  certRole: 'Deputy Director of NCHADS',
  approvedBy: 'Assist. Prof.  Ouk Vichea',
  approvedRole: 'Director of NCHADS-SI',
  contract: '269/26 NCHADS-RGC',
};

export const LOC_SUGGESTIONS = ['NCHADS', 'Phnom Penh - Siemreap', 'Siemreap', 'Siemreap - Phnom Penh'];

export const ACT_SUGGESTIONS = [
  'ART,NPD update and fix issue',
  'ART update and fix issue',
  'DMU-Onesite strengthening on data quality and data analysis by using PDCA approach',
  'Main ART Reporting Scripting update',
  'Main ART Remote Rollout',
  'Main ART Testing',
  'Main ART Pilot',
  'NPD Capture Development',
  'Reporting Documentation',
  'PDMO Meetings monthly reporting',
];

export const EMPTY_ENTRY: TimesheetEntry = { loc: '', pd: '', act: '', just: '' };

const SEED_LINES = [
  '2026-08-03|NCHADS||Main ART Reporting Scripting update|',
  '2026-08-04|NCHADS||Main ART Reporting Scripting update|',
  '2026-08-05|NCHADS||Main ART Reporting Scripting update|',
  '2026-08-06|NCHADS||Main ART Reporting Scripting update|',
  '2026-08-07|NCHADS||Main ART Reporting Scripting update|',
  '2026-08-10|NCHADS||NPD Capture Development|',
  '2026-08-11|NCHADS||NPD Capture Development|',
  '2026-08-12|NCHADS||NPD Capture Development|',
  '2026-08-13|NCHADS||NPD Capture Development|',
  '2026-08-14|NCHADS||PDMO Meetings monthly reporting|',
  '2026-08-17|NCHADS||Main ART Testing|',
  '2026-08-18|NCHADS||Main ART Testing|',
  '2026-08-19|NCHADS||Main ART Testing|',
  '2026-08-20|NCHADS||Main ART Testing|',
  '2026-08-21|NCHADS||Main ART Testing|',
  '2026-08-24|NCHADS||Main ART Pilot|',
  '2026-08-25|NCHADS||Main ART Pilot|',
  '2026-08-26|NCHADS||Main ART Pilot|',
  '2026-08-27|NCHADS||Main ART Pilot|',
  '2026-08-28|NCHADS||Main ART Pilot|',
  '2026-08-31|NCHADS||Main ART Pilot|',
  '2026-09-01|NCHADS||Main ART Remote Rollout|',
  '2026-09-02|NCHADS||Main ART Remote Rollout|',
  '2026-09-03|NCHADS||Main ART Remote Rollout|',
  '2026-09-04|NCHADS||Main ART Remote Rollout|',
  '2026-09-07|NCHADS||Main ART Remote Rollout|',
  '2026-09-08|NCHADS||Main ART Remote Rollout|',
  '2026-09-09|NCHADS||Main ART Remote Rollout|',
  '2026-09-10|NCHADS||Main ART Remote Rollout|',
  '2026-09-11|NCHADS||Main ART Remote Rollout|',
  '2026-09-14|NCHADS||Main ART Remote Rollout|',
  '2026-09-15|NCHADS||Main ART Remote Rollout|',
  '2026-09-16|NCHADS||Main ART Remote Rollout|',
  '2026-09-17|NCHADS||Main ART Remote Rollout|',
  '2026-09-18|NCHADS||Main ART Remote Rollout|',
  '2026-09-21|NCHADS||Main ART Remote Rollout|',
  '2026-09-22|NCHADS||Main ART Remote Rollout|',
  '2026-09-23|NCHADS||Main ART Remote Rollout|',
  '2026-09-25|NCHADS||Main ART Remote Rollout|',
  '2026-09-28|Phnom Penh to Kampong Speu|Y|Travel From Phnom Penh to Kampong Spue|',
  '2026-09-29|Kampong Speu|Y|DMU-On-Site Monitoring and Evaluation of Sites with Inconsistent Period-to-Period Data.|',
  '2026-09-30|Kampong Speu|Y|DMU-On-Site Monitoring and Evaluation of Sites with Inconsistent Period-to-Period Data.|',
  '2026-10-01|Kampong Spue to Phnom Penh|Y|Travel from Kampong Spue to Phnom Penh|',
  '2026-10-02|NCHADS||Reporting Documentation|',
  '2026-10-05|PNP-BTB|Y|Travel from Phnom Penh to Battambang Province|',
  '2026-10-06|BTB|Y|DMU-Onsite Strengthening on data quality and data analysis by using PDCA approach|',
  '2026-10-07|BTB|Y|DMU-Onsite Strengthening on data quality and data analysis by using PDCA approacha|',
  '2026-10-08|BTB|Y|DMU-Onsite Strengthening on data quality and data analysis by using PDCA approach|',
  '2026-10-09|PNP-BTB|Y|Travel from back from Battambang to Phnom Penh|',
  '2026-10-13|NCHADS||Reporting Documentation|',
  '2026-10-14|NCHADS||Reporting Documentation|',
  '2026-10-16|NCHADS||CBS Brainstorm development|',
  '2026-10-19|NCHADS||Linelist VCCT Connect Main VCCT Development|',
  '2026-10-20|NCHADS||ART update and fix issue|',
  '2026-10-21|NCHADS||ART update and fix issue|',
  '2026-10-22|NCHADS||ART update and fix issue|',
  '2026-10-23|NCHADS||ART update and fix issue|',
  '2026-10-26|NCHADS||ART update and fix issue|',
  '2026-10-27|NCHADS||ART update and fix issue|',
  '2026-10-28|NCHADS||ART update and fix issue|',
  '2026-10-30|NCHADS||ART update and fix issue|',
  '2026-11-02|NCHADS||ART,NPD update and fix issue|',
  '2026-11-03|NCHADS||ART,NPD update and fix issue|',
  '2026-11-04|NCHADS||ART,NPD update and fix issue|',
  '2026-11-05|NCHADS||ART,NPD update and fix issue|',
  '2026-11-06|NCHADS||ART,NPD update and fix issue|',
  '2026-11-10|Phnom Penh - Siemreap|Y|Travel from Phnom Penh to Siemreap|',
  '2026-11-11|Siemreap|Y|DMU-Onesite strengthening on data quality and data analysis by using PDCA approach|',
  '2026-11-12|Siemreap|Y|DMU-Onesite strengthening on data quality and data analysis by using PDCA approach|',
  '2026-11-13|Siemreap|Y|DMU-Onesite strengthening on data quality and data analysis by using PDCA approach|',
  '2026-11-14|Siemreap - Phnom Penh|Y|Travel Back from Siemreap to Phnom Penh|',
  '2026-11-16|NCHADS||ART,NPD update and fix issue|',
  '2026-11-17|NCHADS||ART,NPD update and fix issue|',
  '2026-11-18|NCHADS||ART,NPD update and fix issue|',
  '2026-11-19|NCHADS||ART,NPD update and fix issue|',
  '2026-11-20|NCHADS||ART,NPD update and fix issue|',
  '2026-11-26|NCHADS||ART update and fix issue|',
  '2026-11-27|NCHADS||ART update and fix issue|',
  '2026-11-30|NCHADS||ART,NPD update and fix issue|',
];

/** Entries already present in the official workbook (Aug–Dec 2026), used to seed a fresh install. */
export function buildSeedEntries(): Record<string, TimesheetEntry> {
  const out: Record<string, TimesheetEntry> = {};
  for (const line of SEED_LINES) {
    const [iso, loc, pd, act, just] = line.split('|');
    out[iso] = { loc, pd: pd === 'Y' ? 'Y' : '', act, just };
  }
  return out;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function monthKeyOf(y: number, m: number): string {
  return `${y}-${pad2(m)}`;
}

export function parseMonth(monthKey: string): { y: number; m: number } {
  const [y, m] = monthKey.split('-').map(Number);
  return { y, m };
}

export function isoOf(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function dayInfo(iso: string): DayInfo {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay();
  return {
    iso,
    y,
    m,
    d,
    dow,
    wdShort: WD_SHORT[dow],
    wdLong: WD_LONG[dow],
    weekend: dow === 0 || dow === 6,
    holiday: HOLIDAYS[iso] || '',
  };
}

export function monthDays(monthKey: string): DayInfo[] {
  const { y, m } = parseMonth(monthKey);
  const total = new Date(y, m, 0).getDate();
  const out: DayInfo[] = [];
  for (let d = 1; d <= total; d++) out.push(dayInfo(isoOf(y, m, d)));
  return out;
}

export function entryOf(entries: Record<string, TimesheetEntry>, iso: string): TimesheetEntry {
  const e = entries[iso];
  return e ? { loc: e.loc || '', pd: e.pd === 'Y' ? 'Y' : '', act: e.act || '', just: e.just || '' } : { ...EMPTY_ENTRY };
}

export function hasContent(e: TimesheetEntry): boolean {
  return Boolean((e.act || '').trim() || (e.loc || '').trim() || e.pd === 'Y');
}

export function needsJust(day: DayInfo, e: TimesheetEntry): boolean {
  return (day.weekend || Boolean(day.holiday)) && hasContent(e) && !(e.just || '').trim();
}

export function cleanEntry(d: TimesheetEntry): TimesheetEntry {
  return {
    loc: (d.loc || '').trim(),
    pd: d.pd === 'Y' ? 'Y' : '',
    act: (d.act || '').trim(),
    just: (d.just || '').trim(),
  };
}

export function fmtLong(iso: string): string {
  const d = dayInfo(iso);
  return `${d.wdShort} ${d.d} ${MONTH_NAMES[d.m - 1]}`;
}

export function fmtShort(iso: string): string {
  const d = dayInfo(iso);
  return `${d.wdShort} ${d.d} ${MONTH_NAMES[d.m - 1].slice(0, 3)}`;
}

export function monthStats(monthKey: string, entries: Record<string, TimesheetEntry>): MonthStats {
  const days = monthDays(monthKey);
  let weekdays = 0;
  let expected = 0;
  let recordedWork = 0;
  let recordedDays = 0;
  let perDiem = 0;
  const flagged: string[] = [];
  for (const day of days) {
    const e = entryOf(entries, day.iso);
    const has = hasContent(e);
    if (!day.weekend) weekdays++;
    if (!day.weekend && !day.holiday) expected++;
    if (has) recordedDays++;
    if (!day.weekend && !day.holiday && has) recordedWork++;
    if (e.pd === 'Y') perDiem++;
    if (needsJust(day, e)) flagged.push(day.iso);
  }
  return {
    days,
    total: days.length,
    weekdays,
    expected,
    recordedWork,
    recordedDays,
    perDiem,
    flagged,
  };
}

export function timesheetNo(m: number): string {
  return `NCHADS-SI/26-${pad2(m)}`;
}

export function periodLabel(monthKey: string): string {
  const { y, m } = parseMonth(monthKey);
  const total = new Date(y, m, 0).getDate();
  return `01 - ${pad2(total)} ${MONTH_NAMES[m - 1]} ${y}`;
}

export function lastDayLabel(monthKey: string): string {
  const { y, m } = parseMonth(monthKey);
  const total = new Date(y, m, 0).getDate();
  return `${pad2(total)}/${pad2(m)}/${y}`;
}

export function monthSheetName(m: number): string {
  return MONTH_SHEETS[m - 1];
}

/** Excel 1900-system serial for a calendar date. */
export function excelSerial(y: number, m: number, d: number): number {
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000) + 25569;
}

export function defaultMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  if (y === TIMESHEET_YEAR) return monthKeyOf(y, m);
  return `${TIMESHEET_YEAR}-11`;
}
