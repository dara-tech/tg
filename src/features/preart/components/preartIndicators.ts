export const KH_INDICATOR_LABELS: Record<string, string> = {
  '01_active_art_previous': '1. ចំនួនអ្នកជំងឺ ART សកម្មដល់ចុងត្រីមាសមុន',
  '02_active_pre_art_previous': '2. ចំនួនអ្នកជំងឺ Pre-ART សកម្មដល់ចុងត្រីមាសមុន',
  '03_newly_enrolled': '3. ចំនួនអ្នកជំងឺចុះឈ្មោះថ្មី',
  '04_retested_positive': '4. ចំនួនអ្នកជំងឺដែលវិជ្ជមានពីតេស្តបញ្ជាក់',
  '05_newly_initiated': '5. ចំនួនអ្នកជំងឺចាប់ផ្តើមព្យាបាលដោយ ARV ថ្មី',
  '05.1.1_art_same_day': '5.1.1. ក្នុងថ្ងៃតែមួយ',
  '05.1.2_art_1_7_days': '5.1.2. ពី ១ ទៅ ៧ ថ្ងៃ',
  '05.1.3_art_over_7_days': '5.1.3. ច្រើនជាង ៧ ថ្ងៃ',
  '05.2_art_with_tld': '5.2. ចាប់ផ្តើម ART ដោយ TLD',
  '05.3_art_pregnant': '5.3. ចំនួនអ្នកជំងឺ ART ថ្មីដែលមានផ្ទៃពោះ',
  '06_transfer_in': '6. បញ្ជូនចូល',
  '07_lost_and_return': '7. បោះបង់ហើយត្រឡប់',
  '08_tpt_new_start': '8. ចំនួនអ្នកជំងឺចាប់ផ្តើម TPT ក្នុងត្រីមាសនេះ',
  '09.1_dead': '9.1. ស្លាប់',
  '09.2_lost_to_followup': '9.2. បោះបង់',
  '09.3_transfer_out': '9.3. ផ្ទេរចេញ',
  '10_active_pre_art': '10. Pre-ART សកម្ម',
  '11_active_art_current': '11. ART សកម្ម',
  '11.1_eligible_mmd': '11.1. សមស្រប MMD',
  '11.2_mmd': '11.2. MMD',
  '11.3_tld': '11.3. TLD',
  '11.4_tpt_start': '11.4. ចាប់ផ្តើម TPT',
  '11.5_tpt_complete': '11.5. បញ្ចប់ TPT',
  '11.5.1_started_art_over_6m': '11.5.1. ចាប់ផ្តើម ART > 6M',
  '11.6_eligible_vl_test': '11.6. សមស្របតេស្ត VL',
  '11.7_vl_tested_12m': '11.7. VL ក្នុង 12M',
  '11.8_vl_suppression': '11.8. VL បង្ក្រាប',
  '11.9_eligible_eac_high_vl': '11.9. សមស្រប EAC',
  '11.10_eac_session_1': '11.10. EAC 1',
  '11.11_eac_session_2': '11.11. EAC 2',
  '11.12_eac_session_3': '11.12. EAC 3',
  '11.13_vl_followup_6m_after_eac': '11.13. VL តាមដាន ≤6M',
  '11.14_vl_followup_6m_apart_high_vl': '11.14. VL តាមដាន ≥6M',
};

export function indicatorKey(item: any): string {
  return String(
    item?.indicator_id ??
      item?.indicatorId ??
      item?.indicatorCode ??
      item?.indicator_code ??
      item?.indicator ??
      item?.Indicator ??
      item?.code ??
      item?.id ??
      ''
  );
}

const KH_LABELS_BY_CODE: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const label of Object.values(KH_INDICATOR_LABELS)) {
    const m = /^(\d+(?:\.\d+)*)\.\s+/.exec(label);
    if (m && !map[m[1]]) map[m[1]] = label;
  }
  // API-only rows that have no slug-based label
  map['9'] = map['9'] || '9. ចំនួនអ្នកជំងឺដែលចាកចេញពីសេវា';
  return map;
})();

function rawLabelOf(item: any): string {
  const raw =
    item?.Indicator ??
    item?.label ??
    item?.name ??
    item?.title ??
    item?.indicatorName ??
    item?.indicator_name ??
    item?.label_en ??
    item?.name_en;
  return raw === undefined || raw === null ? '' : String(raw).trim();
}

function prettySlug(slug: string): string {
  return slug.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatIndicatorLabel(item: any, idx: number): string {
  const raw = rawLabelOf(item);
  if (raw) {
    if (KH_INDICATOR_LABELS[raw]) return KH_INDICATOR_LABELS[raw];
    const isOld = /^\(old\)\s*/i.test(raw);
    const stripped = raw.replace(/^\(old\)\s*/i, '');
    const m = /^(\d+(?:\.\d+)*)\.?\s+/.exec(stripped);
    if (m) {
      const kh = KH_LABELS_BY_CODE[m[1]];
      if (kh) return isOld ? `(ចាស់) ${kh}` : kh;
      return raw;
    }
    if (!/\s/.test(raw)) {
      if (KH_INDICATOR_LABELS[raw]) return KH_INDICATOR_LABELS[raw];
      if (!/^\d+$/.test(raw)) return prettySlug(raw);
    }
    return raw;
  }
  const id = indicatorKey(item);
  if (id && KH_INDICATOR_LABELS[id]) return KH_INDICATOR_LABELS[id];
  if (id && !/^\d+$/.test(id)) return prettySlug(id);
  return `សូចនាករ ${idx + 1}`;
}

/** "5.1.2. ពី ១ ទៅ ៧ ថ្ងៃ" -> { code: "5.1.2", title: "ពី ១ ទៅ ៧ ថ្ងៃ" } */
export function splitIndicatorLabel(label: string): { code: string; title: string } {
  const match = /^(\d+(?:\.\d+)*)\.?\s+(.+)$/.exec(label.trim());
  if (match) return { code: match[1], title: match[2] };
  return { code: '', title: label.trim() };
}

const VALUE_KEYS = [
  'total',
  'TOTAL',
  'Total',
  'value',
  'VALUE',
  'count',
  'COUNT',
  'result',
  'numerator',
  'sum',
  'qty',
  'amount',
  'reported',
] as const;

const NON_VALUE_KEY = /(^|_)(id|code|year|month|quarter|site|program|sex|gender|status|name|label|date)($|_)/i;

export function formatIndicatorValue(item: any): string {
  if (typeof item !== 'object' || item === null) {
    return item === undefined || item === null || item === '' ? '—' : String(item);
  }
  for (const key of VALUE_KEYS) {
    const v = item[key];
    if (v !== undefined && v !== null && v !== '') return String(v);
  }
  for (const [key, v] of Object.entries(item)) {
    if (NON_VALUE_KEY.test(key) || /ms$/i.test(key)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '—';
}

/** Normalizes list payloads: arrays, `{ indicators: {...} }` maps, or `{ data: [...] }`. */
export function toIndicatorList(res: any): any[] {
  const raw = Array.isArray(res) ? res : res?.indicators ?? res?.data ?? res?.rows ?? res?.results;
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([id, v]) =>
      v && typeof v === 'object' ? { indicator_id: id, ...(v as Record<string, unknown>) } : { indicator_id: id, total: v }
    );
  }
  return [];
}
