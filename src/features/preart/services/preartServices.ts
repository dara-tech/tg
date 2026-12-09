import { preartApi } from './preartApi';

export interface SiteInfo {
  siteCode: string;
  siteName?: string;
  name?: string;
  province?: string;
  [key: string]: unknown;
}

export const siteService = {
  getAllSites: () => preartApi.get<{ sites?: SiteInfo[] } | SiteInfo[]>('/apiv1/auth/sites-registry'),
};

export const reportingService = {
  getAllIndicators: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/indicators-optimized/all', params),
  getIndicatorDetails: (indicatorId: string, params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get(`/apiv1/indicators-optimized/details/${indicatorId}`, params),
  getInfantReport: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/reports/infant-report', params),
  getInfantReportDetails: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/reports/infant-report/details', params),
  getPnttReport: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/reports/pntt-report', params),
  getPnttReportDetails: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/reports/pntt-report/details', params),
};

export const patient360Service = {
  getDictionary: () => preartApi.get('/apiv1/patient-360/dictionary'),
  getDrugs: (siteCode?: string) => preartApi.get('/apiv1/patient-360/drugs', { siteCode }),
  getPatients: (params: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/patient-360/patients', params),
  getVisits: (siteCode: string, params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/patient-360/visits', { siteCode, ...params }),
  search: (siteCode: string, q: string, limit = 20) =>
    preartApi.get('/apiv1/patient-360/search', { siteCode, q, limit }),
  getDetail: (params: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/patient-360', params),
  createRegistration: (siteCode: string, payload: Record<string, unknown>) =>
    preartApi.post('/apiv1/patient-360/registration', { ...payload, siteCode }),
  updateRegistration: (clinicId: string, siteCode: string, payload: Record<string, unknown>) =>
    preartApi.put(`/apiv1/patient-360/registration/${clinicId}`, { ...payload, siteCode }),
  createVisit: (siteCode: string, payload: Record<string, unknown>) =>
    preartApi.post('/apiv1/patient-360/visits', { ...payload, siteCode }),
  updateVisit: (vid: string, siteCode: string, payload: Record<string, unknown>) =>
    preartApi.put(`/apiv1/patient-360/visits/${vid}`, { ...payload, siteCode }),
  getProvinces: (siteCode?: string) => preartApi.get('/apiv1/patient-360/provinces', { siteCode }),
};

export const labService = {
  getTestResults: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/lab/test-results', params),
};

export const vcctService = {
  getPatients: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/vcct/patients', params),
  getDetail: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/vcct/detail', params),
};

export const analyticsService = {
  getStatus: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/analytics/status', params),
  getSyncedPeriods: () => preartApi.get('/apiv1/analytics/synced-periods'),
  getCountry: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/analytics/country', params),
  getProvince: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/analytics/province', params),
  getSummary: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/analytics/summary', params),
  getEtlHistory: (limit = 20) => preartApi.get('/apiv1/analytics/etl-history', { limit }),
  getSitesStatus: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/analytics/sites-status', params),
  getQueryReference: () => preartApi.get('/apiv1/indicators-optimized/query-reference'),
  refresh: (payload: Record<string, unknown>) => preartApi.post('/apiv1/analytics/refresh', payload),
};

export const visualizeService = {
  getCatalog: () => preartApi.get('/apiv1/visualize/catalog'),
  run: (body: Record<string, unknown>) => preartApi.post('/apiv1/visualize/run', body),
};

export const insightService = {
  getCatalog: () => preartApi.get('/apiv1/insight/catalog'),
  run: (body: Record<string, unknown>) => preartApi.post('/apiv1/insight/run', body),
};

export const adminService = {
  getStats: () => preartApi.get('/apiv1/admin/stats'),
  getRoles: () => preartApi.get('/apiv1/admin/roles'),
  getSites: () => preartApi.get('/apiv1/admin/sites'),
  getProvinces: () => preartApi.get('/apiv1/admin/provinces'),
  listUsers: (params?: Record<string, string | number | boolean | undefined>) =>
    preartApi.get('/apiv1/admin/users', params),
  createUser: (payload: Record<string, unknown>) => preartApi.post('/apiv1/admin/users', payload),
  updateUserStatus: (userId: string | number, active: boolean) =>
    preartApi.put(`/apiv1/admin/users/${userId}/status`, { active, statusId: active ? 1 : 0 }),
};

export const aiService = {
  copilotQuery: (query: string, periodLabel?: string) =>
    preartApi.post('/apiv1/ai/copilot-query', { query, periodLabel }),
  getAnomalies: (periodLabel?: string) => preartApi.get('/apiv1/ai/anomalies', { periodLabel }),
  getNarrative: (periodLabel?: string) => preartApi.get('/apiv1/ai/narrative', { periodLabel }),
};
