'use client';
import { useState, useMemo, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Check,
  Circle,
  Calendar as CalendarIcon,
  Trash2,
  Pencil,
  RefreshCw,
  ExternalLink,
  Landmark,
  AlertTriangle,
  Briefcase,
} from 'lucide-react';
import type { BankTransaction } from '@/features/erp/BankTransactionsModal';
import { loadBankState } from '@/features/erp/bankVault';
import { toast } from '@/components/ui/Toast';
import { useHabitSavingStore, getDailySavingTarget } from '@/store/habitSaving.store';
import { useTimesheetStore } from '@/store/timesheet.store';
import { dayInfo } from '@/features/timesheet/timesheetData';
import { EVENTS_STAMP_KEY, mirrorCalendarEvents, readMirroredEvents } from './calendarVault';
import clsx from 'clsx';
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  isSameMonth,
  addDays,
  isToday,
} from 'date-fns';

const BankTransactionsModal = lazy(() =>
  import('@/features/erp/BankTransactionsModal').then((m) => ({ default: m.BankTransactionsModal }))
);

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD inclusive; omitted for single-day events
  time: string; // HH:mm
  category: 'personal' | 'work' | 'reminder' | 'urgent' | 'github' | 'erp';
  completed?: boolean;
  source?: 'local' | 'github' | 'erp';
  sourceUrl?: string;
  sourceMeta?: {
    repo?: string;
    number?: number;
    type?: 'milestone' | 'issue' | 'pr' | 'release' | 'erp' | 'chat';
  };
  durationMin?: number;
  remindMin?: number;
  note?: string;
  chatId?: string;
  chatTitle?: string;
}

export interface SyncConfig {
  githubUsername: string; // e.g. "dara-tech"
  githubRepo?: string; // optional backward compatibility
  githubToken: string; // optional personal access token
  erpApiUrl: string; // optional ERP endpoint
  erpToken: string;
  syncMilestones: boolean;
  syncIssues: boolean;
  syncReleases: boolean;
  lastSyncedAt?: number;
}

const STORAGE_KEY = 'tg_calendar_events_v3';
const DEMO_IDS = ['evt-1', 'evt-2', 'evt-3'];
const SYNC_CONFIG_KEY = 'tg_calendar_sync_config_v2';
const TS_FOCUS_KEY = 'tg_timesheet_focus_day';

type SaveOutcome = 'saved' | 'backup' | 'lost';

/** A blocked webview write is not a failure while the mirror holds the data, so it must not shout. */
function reportSave(outcome: SaveOutcome, label: string) {
  if (outcome === 'backup') toast(`${label} — kept as backup copy`, 'info');
  else if (outcome === 'lost') toast(`${label} — this device blocked the save`, 'error');
  else toast(label, 'success');
}

const DEFAULT_SYNC_CONFIG: SyncConfig = {
  githubUsername: 'dara-tech',
  githubRepo: 'dara-tech/tg',
  githubToken: '',
  erpApiUrl: '',
  erpToken: '',
  syncMilestones: true,
  syncIssues: true,
  syncReleases: true,
};

interface CategoryStyle {
  label: string;
  dot: string;
  pill: string;
}

const CATEGORY_STYLE: Record<CalendarEvent['category'], CategoryStyle> = {
  work: { label: 'Work', dot: 'bg-sky-400', pill: 'bg-sky-400/15 text-sky-300' },
  personal: { label: 'Personal', dot: 'bg-emerald-400', pill: 'bg-emerald-400/15 text-emerald-300' },
  reminder: { label: 'Reminder', dot: 'bg-amber-400', pill: 'bg-amber-400/15 text-amber-300' },
  urgent: { label: 'Urgent', dot: 'bg-rose-400', pill: 'bg-rose-400/15 text-rose-300' },
  github: { label: 'GitHub', dot: 'bg-violet-400', pill: 'bg-violet-400/15 text-violet-300' },
  erp: { label: 'ERP', dot: 'bg-indigo-400', pill: 'bg-indigo-400/15 text-indigo-300' },
};

const CATEGORY_ORDER: Array<CalendarEvent['category']> = ['work', 'personal', 'reminder', 'urgent', 'github', 'erp'];
const CATEGORY_CHIP_BORDER: Record<CalendarEvent['category'], string> = {
  work: 'border-l-sky-400',
  personal: 'border-l-emerald-400',
  reminder: 'border-l-amber-400',
  urgent: 'border-l-rose-400',
  github: 'border-l-violet-400',
  erp: 'border-l-indigo-400',
};
type CalendarFilter = 'all' | CalendarEvent['category'];
const FILTER_OPTIONS: Array<{ id: CalendarFilter; label: string }> = [
  { id: 'all', label: 'All' },
  ...CATEGORY_ORDER.map((c) => ({ id: c, label: CATEGORY_STYLE[c].label })),
];
const WD_SINGLE = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WD_MON_FIRST = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function categoryStyle(c: string): CategoryStyle {
  return (CATEGORY_STYLE as Record<string, CategoryStyle>)[c] ?? CATEGORY_STYLE.work;
}

function isoDate(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

function minutesOf(time: string): number {
  const [h, m] = (time || '').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function endTimeOf(time: string, addMinutes = 60): string {
  const total = ((minutesOf(time) + addMinutes) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDate(iso: string): Date | null {
  const m = ISO_RE.exec(iso || '');
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Inclusive end date of an event, normalised to the start date when absent or invalid. */
function eventEndOf(evt: Pick<CalendarEvent, 'date' | 'endDate'>): string {
  return evt.endDate && ISO_RE.test(evt.endDate) && evt.endDate > evt.date ? evt.endDate : evt.date;
}

function occursOn(evt: CalendarEvent, iso: string): boolean {
  return ISO_RE.test(evt.date) && iso >= evt.date && iso <= eventEndOf(evt);
}

function spanDates(startIso: string, endIso: string): string[] {
  const start = parseIsoDate(startIso);
  const last = parseIsoDate(endIso);
  if (!start || !last) return [startIso];
  const out: string[] = [];
  let day = start;
  for (let i = 0; i < 370 && day <= last; i++) {
    out.push(isoDate(day));
    day = addDays(day, 1);
  }
  return out;
}

function spanLabel(evt: CalendarEvent): string | null {
  const end = eventEndOf(evt);
  if (end === evt.date) return null;
  const a = parseIsoDate(evt.date);
  const b = parseIsoDate(end);
  if (!a || !b) return null;
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return sameMonth
    ? `${format(a, 'EEE d')} – ${format(b, 'EEE d MMM')}`
    : `${format(a, 'EEE d MMM')} – ${format(b, 'EEE d MMM')}`;
}

function gitSourceLabel(meta: CalendarEvent['sourceMeta']): string {
  if (!meta) return '';
  const typeLabel = meta.type && meta.type !== 'erp' ? meta.type.toUpperCase() : '';
  return [meta.repo, meta.number ? `${typeLabel} #${meta.number}`.trim() : ''].filter(Boolean).join(' · ');
}

interface WorkTimesheetStatus {
  kind: 'ok' | 'warn';
  label: string;
  note?: string;
}

function workTimesheetStatus(evt: CalendarEvent, dayIso: string): WorkTimesheetStatus | null {
  if (evt.category !== 'work') return null;
  const info = dayInfo(dayIso);
  if (info.weekend || info.holiday) {
    return {
      kind: 'warn',
      label: 'Needs justification',
      note: info.weekend
        ? 'Weekend work — add a justification in Timesheet'
        : 'Holiday work — add a justification in Timesheet',
    };
  }
  return { kind: 'ok', label: 'Prefills timesheet' };
}

export default function CalendarScreen() {
  const router = useRouter();
  const habits = useHabitSavingStore((s) => s.habits);
  const toggleHabitDate = useHabitSavingStore((s) => s.toggleHabitDate);
  const savingGoals = useHabitSavingStore((s) => s.savingGoals);

  const [view, setView] = useState<'week' | 'month'>('week');
  const [filter, setFilter] = useState<CalendarFilter>('all');
  const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());

  const [events, setEvents] = useState<CalendarEvent[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      let stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        // Migrate only genuine local events from v2 (clear stale mis-dated gh/erp cached events)
        const oldV2 = localStorage.getItem('tg_calendar_events_v2');
        if (oldV2) {
          const parsed = JSON.parse(oldV2);
          if (Array.isArray(parsed)) {
            const cleanLocal = parsed.filter(
              (e: any) =>
                e.source === 'local' ||
                (!e.id.startsWith('gh-') && !e.id.startsWith('erp-') && !DEMO_IDS.includes(e.id))
            );
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanLocal));
            return cleanLocal;
          }
        }
      } else {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter((e: any) => !DEMO_IDS.includes(e.id));
        }
      }
    } catch {}
    return [];
  });

  const [syncConfig, setSyncConfig] = useState<SyncConfig>(() => {
    if (typeof window === 'undefined') return DEFAULT_SYNC_CONFIG;
    try {
      const stored = localStorage.getItem(SYNC_CONFIG_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          ...DEFAULT_SYNC_CONFIG,
          ...parsed,
          githubUsername: parsed.githubUsername || (parsed.githubRepo ? parsed.githubRepo.split('/')[0] : 'dara-tech'),
        };
      }
    } catch {}
    return DEFAULT_SYNC_CONFIG;
  });

  const [isSyncing, setIsSyncing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bankModalOpen, setBankModalOpen] = useState(false);

  // Bank ERP transactions for financial cashflow insights
  const [bankTxs, setBankTxs] = useState<any[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem('tg_bank_transactions_v1');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const loadBankTxs = () => {
      try {
        const stored = localStorage.getItem('tg_bank_transactions_v1');
        if (stored) setBankTxs(JSON.parse(stored));
      } catch {}
      void loadBankState()
        .then((state) => {
          if (state) setBankTxs(state.transactions);
        })
        .catch(() => {});
    };
    loadBankTxs();
    window.addEventListener('focus', loadBankTxs);
    return () => window.removeEventListener('focus', loadBankTxs);
  }, []);

  // New Event Form State
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('09:00');
  const [newEndDate, setNewEndDate] = useState('');
  const [newCategory, setNewCategory] = useState<CalendarEvent['category']>('work');

  // Clock ticker for dual timezones
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);

  // Reload sync config whenever user returns from Profile Settings
  useEffect(() => {
    const reloadConfig = () => {
      try {
        const stored = localStorage.getItem(SYNC_CONFIG_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          setSyncConfig({
            ...DEFAULT_SYNC_CONFIG,
            ...parsed,
            githubUsername: parsed.githubUsername || (parsed.githubRepo ? parsed.githubRepo.split('/')[0] : 'dara-tech'),
          });
        }
      } catch {}
    };
    reloadConfig();
    window.addEventListener('focus', reloadConfig);
    return () => window.removeEventListener('focus', reloadConfig);
  }, []);

  const lastMirrorRef = useRef('');
  const [mirrorChecked, setMirrorChecked] = useState(false);

  /** 'saved' = browser storage, 'backup' = durable mirror only, 'lost' = neither accepted the write. */
  const persistEvents = useCallback(async (next: CalendarEvent[]): Promise<SaveOutcome> => {
    const serialized = JSON.stringify(next);
    const at = Date.now();
    let localOk = true;
    try {
      if (localStorage.getItem(STORAGE_KEY) !== serialized) {
        localStorage.setItem(STORAGE_KEY, serialized);
        // A restricted webview accepts the write and drops it, so confirm before telling others to re-read.
        localOk = localStorage.getItem(STORAGE_KEY) === serialized;
        if (localOk) {
          // Readers compare this stamp with the mirror's age: a dropped write leaves both stale together.
          localStorage.setItem(EVENTS_STAMP_KEY, String(at));
          window.dispatchEvent(new CustomEvent('tg-calendar-sync'));
        }
      }
    } catch {
      localOk = false;
    }
    let mirrored = true;
    if (serialized !== lastMirrorRef.current) {
      mirrored = await mirrorCalendarEvents(next, at);
      if (mirrored) lastMirrorRef.current = serialized;
    }
    if (mirrored && !localOk) {
      // The timesheet also reads the mirror, so it needs a signal that bypasses this screen's own
      // storage listener — re-reading blocked storage here would restore a dropped write.
      window.dispatchEvent(new CustomEvent('tg-calendar-vault-sync'));
    }
    return localOk ? 'saved' : mirrored ? 'backup' : 'lost';
  }, []);

  /**
   * Some iOS launches drop or silently lose web storage writes, so the mirrored copy is merged back
   * on boot. Deletions are mirrored too, so nothing a user removed comes back.
   */
  useEffect(() => {
    let alive = true;
    const recover = async () => {
      try {
        const mirrored = await readMirroredEvents();
        const restored = Array.isArray(mirrored)
          ? (mirrored as CalendarEvent[]).filter((e) => !DEMO_IDS.includes(e.id))
          : [];
        if (alive && restored.length > 0) {
          setEvents((prev) => {
            const ids = new Set(prev.map((e) => e.id));
            const missing = restored.filter((e) => !ids.has(e.id));
            return missing.length > 0 ? [...prev, ...missing] : prev;
          });
        }
      } finally {
        if (alive) setMirrorChecked(true);
      }
    };
    void recover();
    return () => {
      alive = false;
    };
  }, []);

  // Background persistence stays silent — only an explicit action reports how the save landed.
  useEffect(() => {
    if (!mirrorChecked) return;
    void persistEvents(events);
  }, [events, persistEvents, mirrorChecked]);

  useEffect(() => {
    const reloadFromStorage = () => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        const parsed = stored ? JSON.parse(stored) : [];
        if (Array.isArray(parsed)) setEvents(parsed as CalendarEvent[]);
      } catch {}
    };
    window.addEventListener('tg-calendar-sync', reloadFromStorage);
    window.addEventListener('storage', reloadFromStorage);
    return () => {
      window.removeEventListener('tg-calendar-sync', reloadFromStorage);
      window.removeEventListener('storage', reloadFromStorage);
    };
  }, []);

  /**
   * Syncs milestones, issues, and releases from GitHub by Username & ERP
   */
  const handleSyncGithubAndErp = useCallback(async (customCfg?: SyncConfig, quiet = false) => {
    let cfg = customCfg || syncConfig;
    try {
      const stored = localStorage.getItem(SYNC_CONFIG_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        cfg = {
          ...DEFAULT_SYNC_CONFIG,
          ...parsed,
          githubUsername: parsed.githubUsername || (parsed.githubRepo ? parsed.githubRepo.split('/')[0] : 'dara-tech'),
        };
        setSyncConfig(cfg);
      }
    } catch {}

    const username = (cfg.githubUsername || (cfg.githubRepo ? cfg.githubRepo.split('/')[0] : '')).trim().replace(/^@/, '');

    if (!username && !cfg.erpApiUrl.trim()) {
      toast('Configure GitHub Username in Profile Settings', 'error');
      return;
    }

    setIsSyncing(true);
    const newSyncedEvents: CalendarEvent[] = [];

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
    };
    if (cfg.githubToken.trim()) {
      const t = cfg.githubToken.trim();
      headers.Authorization = t.startsWith('github_pat_') || t.startsWith('ghp_') ? `Bearer ${t}` : `token ${t}`;
    }

    try {
      // 1. Fetch GitHub User Activity Stream (Pushes, Commits, Activity)
      if (username) {
        try {
          const evRes = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events?per_page=40`, {
            headers,
          });
          if (evRes.ok) {
            const evData = await evRes.json();
            if (Array.isArray(evData)) {
              evData.forEach((ev: {
                id: string;
                type: string;
                created_at: string;
                repo: { name: string };
                payload?: { ref?: string; action?: string; issue?: { title?: string; number?: number }; pull_request?: { title?: string; number?: number } };
              }) => {
                const targetDate = format(new Date(ev.created_at), 'yyyy-MM-dd');
                const time = ev.created_at.slice(11, 16) || '12:00';
                const repoShort = ev.repo?.name?.split('/')[1] || ev.repo?.name || 'repo';

                let title = `[${ev.type.replace('Event', '')} · ${repoShort}]`;
                if (ev.type === 'PushEvent') {
                  const branch = ev.payload?.ref?.replace('refs/heads/', '') || 'main';
                  title = `[Push · ${repoShort}] Pushed to ${branch}`;
                } else if (ev.type === 'PullRequestEvent') {
                  title = `[PR · ${repoShort}] ${ev.payload?.action || 'updated'} #${ev.payload?.pull_request?.number || ''}`;
                } else if (ev.type === 'IssuesEvent') {
                  title = `[Issue · ${repoShort}] ${ev.payload?.action || 'activity'} #${ev.payload?.issue?.number || ''}`;
                } else if (ev.type === 'CreateEvent') {
                  title = `[Branch · ${repoShort}] Created ${ev.payload?.ref || 'ref'}`;
                } else if (ev.type === 'ReleaseEvent') {
                  title = `[Release · ${repoShort}] Published release`;
                }

                newSyncedEvents.push({
                  id: `gh-ev-${ev.id}`,
                  title,
                  date: targetDate,
                  time,
                  category: 'github',
                  source: 'github',
                  sourceUrl: `https://github.com/${ev.repo.name}`,
                  completed: true,
                  sourceMeta: { repo: ev.repo.name, type: 'issue' },
                });
              });
            }
          }
        } catch (err) {
          console.warn('[Calendar] GitHub user events stream failed:', err);
        }
      }

      // 2. Fetch GitHub Issues / PRs involving the user across GitHub
      if (username && cfg.syncIssues) {
        try {
          const query = encodeURIComponent(`involves:${username}`);
          const res = await fetch(`https://api.github.com/search/issues?q=${query}&sort=updated&order=desc&per_page=40`, {
            headers,
          });
          if (res.ok) {
            const data = await res.json();
            const items = data.items || [];
            if (Array.isArray(items)) {
              items.forEach((iss: {
                id: number;
                number: number;
                title: string;
                html_url: string;
                created_at: string;
                closed_at?: string;
                milestone?: { due_on?: string; title?: string };
                pull_request?: unknown;
                state?: string;
                repository_url: string;
              }) => {
                const isPr = Boolean(iss.pull_request);
                const repoName = iss.repository_url ? iss.repository_url.split('/').slice(-2).join('/') : '';
                const isOpen = iss.state === 'open';

                // Real target date: Milestone due date if assigned, otherwise actual creation date (NEVER force todayStr for old tasks)
                const targetDate = iss.milestone?.due_on
                  ? format(new Date(iss.milestone.due_on), 'yyyy-MM-dd')
                  : format(new Date(iss.created_at), 'yyyy-MM-dd');
                const time = iss.created_at ? iss.created_at.slice(11, 16) : '14:00';

                newSyncedEvents.push({
                  id: `gh-i-${iss.id}`,
                  title: `${isPr ? '[PR' : '[Issue'} #${iss.number}${repoName ? ` · ${repoName.split('/')[1] || repoName}` : ''}] ${iss.title}`,
                  date: targetDate,
                  time,
                  category: 'github',
                  source: 'github',
                  sourceUrl: iss.html_url,
                  completed: !isOpen,
                  sourceMeta: { repo: repoName, number: iss.number, type: isPr ? 'pr' : 'issue' },
                });
              });
            }
          }
        } catch (err) {
          console.warn('[Calendar] GitHub user issues sync failed:', err);
        }
      }

      // 3. Fetch User Repositories to extract Milestones & Releases
      if (username && (cfg.syncMilestones || cfg.syncReleases)) {
        try {
          const reposRes = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=pushed&per_page=6`, {
            headers,
          });
          if (reposRes.ok) {
            const repos = await reposRes.json();
            if (Array.isArray(repos)) {
              for (const repo of repos) {
                if (cfg.syncMilestones && repo.full_name) {
                  try {
                    const mRes = await fetch(`https://api.github.com/repos/${repo.full_name}/milestones?state=all&per_page=10`, {
                      headers,
                    });
                    if (mRes.ok) {
                      const milestones = await mRes.json();
                      if (Array.isArray(milestones)) {
                        milestones.forEach((m: { id: number; title: string; due_on?: string; created_at?: string; html_url?: string; state?: string }) => {
                          const targetDate = m.due_on
                            ? format(new Date(m.due_on), 'yyyy-MM-dd')
                            : (m.created_at ? format(new Date(m.created_at), 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'));
                          newSyncedEvents.push({
                            id: `gh-m-${m.id}`,
                            title: `[Milestone · ${repo.name}] ${m.title}`,
                            date: targetDate,
                            time: '10:00',
                            category: 'github',
                            source: 'github',
                            sourceUrl: m.html_url,
                            completed: m.state === 'closed',
                            sourceMeta: { repo: repo.full_name, type: 'milestone' },
                          });
                        });
                      }
                    }
                  } catch {}
                }

                if (cfg.syncReleases && repo.full_name && repos.indexOf(repo) < 3) {
                  try {
                    const rRes = await fetch(`https://api.github.com/repos/${repo.full_name}/releases?per_page=5`, {
                      headers,
                    });
                    if (rRes.ok) {
                      const releases = await rRes.json();
                      if (Array.isArray(releases)) {
                        releases.forEach((rel: { id: number; name?: string; tag_name: string; published_at: string; html_url: string }) => {
                          const targetDate = format(new Date(rel.published_at), 'yyyy-MM-dd');
                          newSyncedEvents.push({
                            id: `gh-r-${rel.id}`,
                            title: `[Release · ${repo.name}] ${rel.name || rel.tag_name}`,
                            date: targetDate,
                            time: '12:00',
                            category: 'github',
                            source: 'github',
                            sourceUrl: rel.html_url,
                            completed: true,
                            sourceMeta: { repo: repo.full_name, type: 'release' },
                          });
                        });
                      }
                    }
                  } catch {}
                }
              }
            }
          }
        } catch (err) {
          console.warn('[Calendar] GitHub repos sync failed:', err);
        }
      }

      // 4. Fetch Custom ERP System Feed (if configured)
      if (cfg.erpApiUrl.trim()) {
        try {
          const erpHeaders: Record<string, string> = {};
          if (cfg.erpToken.trim()) erpHeaders.Authorization = `Bearer ${cfg.erpToken.trim()}`;
          const res = await fetch(cfg.erpApiUrl.trim(), { headers: erpHeaders });
          if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : data.events || data.items || [];
            list.forEach((item: { id?: string | number; title: string; date: string; time?: string; url?: string; completed?: boolean }) => {
              newSyncedEvents.push({
                id: `erp-${item.id || Math.random()}`,
                title: `[ERP] ${item.title}`,
                date: item.date,
                time: item.time || '09:00',
                category: 'erp',
                source: 'erp',
                sourceUrl: item.url,
                completed: item.completed ?? false,
                sourceMeta: { type: 'erp' },
              });
            });
          }
        } catch (err) {
          console.warn('[Calendar] ERP feed sync failed:', err);
        }
      }

      // Merge synced items into events (replacing older synced items, preserving local user events)
      setEvents((prev) => {
        const localOnly = prev.filter((e) => e.source === 'local' || (!e.source && !e.id.startsWith('gh-') && !e.id.startsWith('erp-')));
        return [...localOnly, ...newSyncedEvents];
      });

      setSyncConfig((prev) => ({ ...prev, lastSyncedAt: Date.now() }));
      if (!quiet) toast(`Synced ${newSyncedEvents.length} items for @${username || 'GitHub'}`, 'success');
    } catch {
      if (!quiet) toast('Failed to sync GitHub / ERP calendar', 'error');
    } finally {
      setIsSyncing(false);
    }
  }, [syncConfig]);

  useEffect(() => {
    const lastSync = syncConfig.lastSyncedAt || 0;
    // Opening the screen must not interrupt with a toast; only the Sync button reports.
    if (Date.now() - lastSync > 15 * 60 * 1000) {
      handleSyncGithubAndErp(undefined, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      toast('Add a title first', 'error');
      return;
    }
    const endDate = ISO_RE.test(newEndDate) ? newEndDate : formBaseKey;
    if (endDate < formBaseKey) {
      toast("End date can't be before the date", 'error');
      return;
    }
    if (editingEvent) {
      const next = events.map((ev) => {
        if (ev.id !== editingEvent.id) return ev;
        const updated: CalendarEvent = { ...ev, title, time: newTime || '09:00', category: newCategory };
        if (endDate > ev.date) updated.endDate = endDate;
        else delete updated.endDate;
        return updated;
      });
      setEvents(next);
      void persistEvents(next).then((outcome) => reportSave(outcome, 'Event updated'));
    } else {
      const newEvent: CalendarEvent = {
        id: `evt-${Date.now()}`,
        title,
        date: selectedKey,
        ...(endDate > selectedKey ? { endDate } : {}),
        time: newTime || '09:00',
        category: newCategory,
        source: 'local',
      };
      const next = [...events, newEvent];
      setEvents(next);
      void persistEvents(next).then((outcome) => reportSave(outcome, 'Event added to calendar'));
    }
    setNewTitle('');
    setNewEndDate(formBaseKey);
    closeAddScreen();
  };

  const handleDeleteEvent = (id: string) => {
    const next = events.filter((e) => e.id !== id);
    setEvents(next);
    void persistEvents(next).then((outcome) => reportSave(outcome, 'Event removed'));
  };

  const handleToggleComplete = (id: string) => {
    setEvents((prev) =>
      prev.map((e) => (e.id === id ? { ...e, completed: !e.completed } : e))
    );
  };

  const handleSyncBankToCalendar = (tx: BankTransaction) => {
    const symbol = tx.currency === 'USD' ? '$' : '៛';
    const amountStr = `${tx.type === 'credit' ? '+' : '-'}${symbol}${tx.amount.toLocaleString()}`;
    const newEvt: CalendarEvent = {
      id: `bank-tx-${tx.id}`,
      title: `[${tx.bank} ${tx.type === 'credit' ? 'Income' : 'Expense'}] ${amountStr} · ${tx.description}`,
      date: tx.date,
      time: tx.time || '12:00',
      category: 'erp',
      source: 'erp',
      completed: true,
      sourceMeta: { type: 'erp' },
    };
    setEvents((prev) => [newEvt, ...prev]);
    toast(`Synced ${tx.bank} transaction to Calendar`, 'success');
  };

  // Derived view state
  const selectedKey = isoDate(selectedDate);
  const todayKey = isoDate(currentTime);
  const isSelectedToday = selectedKey === todayKey;
  const nowMinutes = currentTime.getHours() * 60 + currentTime.getMinutes();
  const nowLabel = format(currentTime, 'HH:mm');
  const monthLabel = format(view === 'month' ? currentMonth : selectedDate, 'MMMM yyyy');

  const editingEvent = editingId ? events.find((e) => e.id === editingId) ?? null : null;
  const formBaseKey = editingEvent ? editingEvent.date : selectedKey;
  const formBaseDate = parseIsoDate(formBaseKey) ?? selectedDate;

  const stripRef = useRef<HTMLDivElement | null>(null);
  const stripDates = useMemo(() => {
    const start = addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), -84);
    return Array.from({ length: 365 }, (_, i) => addDays(start, i));
  }, []);

  useEffect(() => {
    if (view !== 'week') return;
    const strip = stripRef.current;
    if (!strip || strip.clientWidth === 0) return;
    const el = strip.querySelector<HTMLElement>(`[data-day="${selectedKey}"]`);
    if (!el) return;
    const target = el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }, [selectedKey, view]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 });
    const days: Date[] = [];
    let day = start;
    while (day <= end) {
      days.push(day);
      day = addDays(day, 1);
    }
    return days;
  }, [currentMonth]);

  const eventDatesMap = useMemo(() => {
    const map = new Map<string, Array<CalendarEvent['category']>>();
    events.forEach((e) => {
      for (const iso of spanDates(e.date, eventEndOf(e))) {
        const list = map.get(iso) || [];
        if (!list.includes(e.category)) list.push(e.category);
        map.set(iso, list);
      }
    });
    bankTxs.forEach((t: any) => {
      if (!t.date) return;
      const list = map.get(t.date) || [];
      if (!list.includes('erp')) list.push('erp');
      map.set(t.date, list);
    });
    return map;
  }, [events, bankTxs]);

  const dayEvents = useMemo(
    () => events.filter((e) => occursOn(e, selectedKey)).sort((a, b) => minutesOf(a.time) - minutesOf(b.time)),
    [events, selectedKey]
  );
  const visibleEvents = useMemo(
    () => (filter === 'all' ? dayEvents : dayEvents.filter((e) => e.category === filter)),
    [dayEvents, filter]
  );
  const doneCount = dayEvents.filter((e) => e.completed).length;

  type TimelineItem = { kind: 'event'; evt: CalendarEvent } | { kind: 'now' };
  const timelineItems = useMemo(() => {
    const items: TimelineItem[] = [];
    let nowPlaced = false;
    for (const evt of visibleEvents) {
      if (isSelectedToday && !nowPlaced && minutesOf(evt.time) > nowMinutes) {
        items.push({ kind: 'now' });
        nowPlaced = true;
      }
      items.push({ kind: 'event', evt });
    }
    if (isSelectedToday && !nowPlaced && items.length > 0) items.push({ kind: 'now' });
    return items;
  }, [visibleEvents, isSelectedToday, nowMinutes]);

  const nextSlot = useMemo(() => {
    if (visibleEvents.length === 0) return '09:00';
    const next = endTimeOf(visibleEvents[visibleEvents.length - 1].time);
    return minutesOf(next) >= 22 * 60 ? '09:00' : next;
  }, [visibleEvents]);

  const savedOnDay = useMemo(
    () =>
      savingGoals
        .flatMap((g) => g.deposits)
        .filter((d) => d.date === selectedKey)
        .reduce((sum, d) => sum + d.amount, 0),
    [savingGoals, selectedKey]
  );
  const dailyTarget = useMemo(
    () => savingGoals.reduce((sum, g) => sum + getDailySavingTarget(g), 0),
    [savingGoals]
  );
  const showCare = habits.length > 0 || savingGoals.length > 0;

  const dotsFor = (iso: string) => (eventDatesMap.get(iso) || []).slice(0, 4);
  const atToday = isToday(selectedDate) && (view === 'week' || isSameMonth(currentMonth, new Date()));
  const desktopAtToday = isToday(selectedDate) && isSameMonth(currentMonth, new Date());

  // Desktop month grid shows event chips inside each day cell.
  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    events.forEach((e) => {
      for (const iso of spanDates(e.date, eventEndOf(e))) {
        const list = map.get(iso) || [];
        list.push(e);
        map.set(iso, list);
      }
    });
    map.forEach((list) => list.sort((a, b) => minutesOf(a.time) - minutesOf(b.time)));
    return map;
  }, [events]);

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => eventEndOf(e) >= todayKey && !e.completed)
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
        .slice(0, 4),
    [events, todayKey]
  );

  const lastSyncLabel = syncConfig.lastSyncedAt
    ? format(new Date(syncConfig.lastSyncedAt), 'd MMM, HH:mm')
    : '';

  const stepNav = (dir: 1 | -1) => {
    const next = dir > 0 ? addMonths(currentMonth, 1) : subMonths(currentMonth, 1);
    setCurrentMonth(next);
    if (!isSameMonth(selectedDate, next)) {
      const day = Math.min(selectedDate.getDate(), endOfMonth(next).getDate());
      setSelectedDate(new Date(next.getFullYear(), next.getMonth(), day));
    }
  };

  const toggleView = () => {
    if (view === 'week') {
      setCurrentMonth(startOfMonth(selectedDate));
      setView('month');
    } else {
      setView('week');
    }
  };

  const handleToday = () => {
    const now = new Date();
    setCurrentTime(now);
    setSelectedDate(now);
    setCurrentMonth(now);
  };

  const selectDay = (day: Date) => {
    setSelectedDate(day);
    if (view === 'month' && !isSameMonth(day, currentMonth)) setCurrentMonth(startOfMonth(day));
  };

  const closeAddScreen = () => {
    setAddOpen(false);
    setEditingId(null);
  };

  const openAddScreen = (time = '09:00') => {
    setEditingId(null);
    setNewTitle('');
    setNewTime(time);
    setNewEndDate(selectedKey);
    setNewCategory('work');
    setAddOpen(true);
  };

  const openEditScreen = (evt: CalendarEvent) => {
    setEditingId(evt.id);
    setNewTitle(evt.title);
    setNewTime(evt.time || '09:00');
    setNewEndDate(eventEndOf(evt));
    setNewCategory(evt.category);
    setAddOpen(true);
  };

  useEffect(() => {
    if (!addOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddOpen(false);
        setEditingId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addOpen]);

  const openErpBank = () => {
    if (typeof window !== 'undefined') sessionStorage.setItem('tg_nav_origin', 'calendar');
    router.push('/erp');
  };

  const handleOpenTimesheetDay = (iso: string) => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(TS_FOCUS_KEY, iso);
      } catch {}
    }
    useTimesheetStore.getState().setMonth(iso.slice(0, 7));
    router.push('/timesheet');
  };

  if (addOpen) {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-tg-bg select-none">
        <div className="mx-auto flex h-full w-full max-w-2xl flex-col overflow-hidden">
          {/* Header */}
          <header className="safe-top grid shrink-0 grid-cols-[1fr_auto_1fr] items-center px-3.5 pb-1.5 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={closeAddScreen}
                aria-label="Back to calendar"
                title="Back to calendar"
                className="grid h-8 w-8 place-items-center rounded-full bg-tg-bg-secondary text-[#9DB8AA] ring-1 ring-inset ring-tg-border/90 transition-transform active:scale-95"
              >
                <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </button>
            </div>
            <div className="whitespace-nowrap text-center text-[17.5px] font-extrabold tracking-[-0.015em] text-tg-text">
              {editingEvent ? 'Edit event' : 'New event'}
            </div>
            <div />
          </header>

          <form onSubmit={handleAddEvent} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto scrollbar-hide px-3.5 pb-8 pt-2">
              <div>
                <label
                  htmlFor="calendar-event-title"
                  className="mb-1.5 block px-0.5 text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-hint"
                >
                  Title
                </label>
                <input
                  id="calendar-event-title"
                  type="text"
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. PMU meeting, report review…"
                  className="h-11 w-full rounded-[14px] bg-tg-surface px-3.5 text-[14px] font-semibold text-tg-text outline-none ring-1 ring-inset ring-tg-border/90 transition-shadow placeholder:font-medium placeholder:text-[#527563] focus:ring-emerald-400/50"
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <div className="mb-1.5 block px-0.5 text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-hint">
                    Date
                  </div>
                  <div className="flex h-11 min-w-0 items-center gap-1.5 rounded-[14px] bg-tg-surface px-3 text-[13px] font-bold text-[#D6E8DE] ring-1 ring-inset ring-tg-border/90">
                    <CalendarIcon className="h-[14px] w-[14px] shrink-0 text-emerald-300" />
                    <span className="truncate">{format(formBaseDate, 'EEE d MMM')}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <label
                    htmlFor="calendar-event-end-date"
                    className="mb-1.5 block px-0.5 text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-hint"
                  >
                    End date
                  </label>
                  <input
                    id="calendar-event-end-date"
                    type="date"
                    min={formBaseKey}
                    value={newEndDate}
                    onChange={(e) => setNewEndDate(e.target.value)}
                    className="block h-11 w-full min-w-0 max-w-full appearance-none rounded-[14px] bg-tg-surface px-3 text-[13px] font-bold tabular-nums text-[#D6E8DE] outline-none ring-1 ring-inset ring-tg-border/90 focus:ring-emerald-400/50 [&::-webkit-date-and-time-value]:text-left"
                  />
                </div>
              </div>

              <div className="mt-3">
                <label
                  htmlFor="calendar-event-time"
                  className="mb-1.5 block px-0.5 text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-hint"
                >
                  Time
                </label>
                <input
                  id="calendar-event-time"
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="block h-11 w-full min-w-0 max-w-full appearance-none rounded-[14px] bg-tg-surface px-3.5 text-[14px] font-semibold tabular-nums text-tg-text outline-none ring-1 ring-inset ring-tg-border/90 focus:ring-emerald-400/50 [&::-webkit-date-and-time-value]:text-left"
                />
              </div>

              <div className="mt-4">
                <div className="mb-1.5 px-0.5 text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-hint">
                  Category
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {CATEGORY_ORDER.map((cat) => {
                    const style = CATEGORY_STYLE[cat];
                    const active = newCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewCategory(cat)}
                        aria-pressed={active}
                        className={clsx(
                          'flex h-11 items-center justify-center gap-1.5 rounded-[14px] text-[12px] font-bold transition-colors',
                          active
                            ? 'bg-emerald-500/20 text-tg-text ring-1 ring-inset ring-emerald-400/40'
                            : 'bg-tg-bg-secondary/60 text-tg-text-secondary ring-1 ring-inset ring-tg-border/85'
                        )}
                      >
                        <span className={clsx('h-[7px] w-[7px] shrink-0 rounded-full', style.dot)} />
                        {style.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {newCategory === 'work' && (
                <div className="mt-3 flex items-start gap-2 rounded-[14px] bg-sky-400/[0.08] px-3 py-2.5 text-[11px] leading-[1.45] text-[#A9D8EC] ring-1 ring-inset ring-sky-400/[0.18]">
                  <Briefcase className="mt-px h-3.5 w-3.5 shrink-0 text-sky-300" />
                  <span>
                    <b className="font-bold text-[#D7EEF9]">Work</b> events prefill your timesheet on every day they
                    span. Weekend or holiday work asks for a justification.
                  </span>
                </div>
              )}

              <button
                type="submit"
                className="mt-4 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-[linear-gradient(180deg,#129C71,#0B7E59)] text-[14.5px] font-bold text-white transition-transform active:scale-[0.985]"
              >
                {editingEvent ? (
                  <>
                    <Check className="h-4 w-4" strokeWidth={2.6} />
                    Save changes
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" strokeWidth={2.6} />
                    Add event
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const agendaContent = (
    <>
          <div className="flex items-baseline justify-between gap-2 px-[3px] pb-2 pt-[3px]">
            <div className="text-[15.5px] font-extrabold leading-tight tracking-[-0.015em] text-tg-text">
              {isSelectedToday ? (
                <>
                  <span>Today</span>
                  <span className="ml-1.5 text-[11.5px] font-semibold text-tg-text-secondary">
                    {format(selectedDate, 'EEEE, d MMMM')}
                  </span>
                </>
              ) : (
                format(selectedDate, 'EEEE, d MMMM')
              )}
            </div>
            {dayEvents.length > 0 && (
              <div className="shrink-0 text-[10.5px] font-semibold text-[#7C9789]">
                {filter === 'all' ? `${doneCount} of ${dayEvents.length} done` : `${visibleEvents.length} of ${dayEvents.length} shown`}
              </div>
            )}
          </div>

          {visibleEvents.length === 0 ? (
            <div className="mb-1 rounded-2xl bg-tg-bg-secondary/45 px-3.5 pb-3.5 pt-[18px] text-center ring-1 ring-inset ring-tg-border/75">
              <div className="mx-auto mb-2 grid h-[34px] w-[34px] place-items-center rounded-xl bg-tg-surface/70 text-tg-text-hint">
                <CalendarIcon className="h-4 w-4" />
              </div>
              <p className="mb-2.5 text-[11.5px] font-medium text-tg-text-secondary">
                {filter === 'all'
                  ? `No events on ${format(selectedDate, 'EEE d MMM')}`
                  : `No ${categoryStyle(filter).label} events this day`}
              </p>
              <button
                type="button"
                onClick={() => openAddScreen('09:00')}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[13px] bg-tg-bg-secondary/45 px-4 text-[11.5px] font-semibold text-tg-text-secondary ring-1 ring-inset ring-tg-border/75 transition-transform active:scale-[0.985]"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-300" strokeWidth={2.4} />
                Add event
              </button>
            </div>
          ) : (
            <>
              <div>
                {timelineItems.map((item, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === timelineItems.length - 1;
                  const railLine = (
                    <span
                      className={clsx(
                        'absolute left-1/2 w-[1.5px] -translate-x-1/2 bg-tg-border',
                        isFirst ? 'top-4' : 'top-0',
                        isLast ? 'h-4' : '-bottom-2'
                      )}
                    />
                  );

                  if (item.kind === 'now') {
                    return (
                      <div key="now" className="grid grid-cols-[40px_18px_1fr] pb-2">
                        <div className="pr-0.5 pt-3.5 text-right text-[8.5px] font-extrabold uppercase leading-tight tracking-[0.07em] text-rose-300">
                          Now
                        </div>
                        <div className="relative flex justify-center">
                          {railLine}
                          <span className="relative mt-4 h-[9px] w-[9px] shrink-0 rounded-full bg-rose-400 ring-[3px] ring-tg-bg" />
                        </div>
                        <div className="flex items-center gap-1.5 pt-1.5">
                          <span className="text-[8.5px] font-extrabold uppercase tracking-[0.05em] text-rose-300">{nowLabel}</span>
                          <i className="h-[1.5px] flex-1 rounded-full bg-gradient-to-r from-rose-400/75 to-rose-400/10" />
                        </div>
                      </div>
                    );
                  }

                  const evt = item.evt;
                  const style = categoryStyle(evt.category);
                  const ts = workTimesheetStatus(evt, selectedKey);
                  const spanText = spanLabel(evt);
                  const isLocal = evt.source === 'local' || !evt.source;
                  const gitLabel = evt.source === 'github' ? gitSourceLabel(evt.sourceMeta) : '';

                  return (
                    <div key={evt.id} className="grid grid-cols-[40px_18px_1fr] pb-2">
                      <div className="pr-0.5 pt-3 text-right leading-tight">
                        <div className="text-[10.5px] font-bold tabular-nums text-tg-text-secondary">{evt.time}</div>
                        <div className="text-[9px] font-semibold tabular-nums text-tg-text-hint">{endTimeOf(evt.time)}</div>
                      </div>
                      <div className="relative flex justify-center">
                        {railLine}
                        <span
                          className={clsx(
                            'relative mt-4 h-[9px] w-[9px] shrink-0 rounded-full ring-[3px] ring-tg-bg',
                            style.dot,
                            evt.completed && 'opacity-45'
                          )}
                        />
                      </div>
                      <div className="min-w-0 overflow-hidden rounded-2xl">
                        <div className="flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden scrollbar-hide">
                          <div
                            className={clsx(
                              'flex w-full shrink-0 snap-start snap-always items-start gap-2 rounded-2xl bg-tg-bg-secondary/60 pb-2.5 pl-2.5 pr-2 pt-[9px] ring-1 ring-inset ring-tg-border/85 transition-colors hover:bg-tg-bg-secondary/80',
                              evt.completed && 'opacity-55'
                            )}
                          >
                        <button
                          type="button"
                          onClick={() => handleToggleComplete(evt.id)}
                          aria-label={evt.completed ? 'Mark not done' : 'Mark done'}
                          title={evt.completed ? 'Mark not done' : 'Mark done'}
                          className={clsx(
                            'mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full ring-[1.5px] ring-inset transition-colors active:scale-90',
                            evt.completed
                              ? 'bg-emerald-500/30 text-emerald-200 ring-emerald-400/60'
                              : 'text-transparent ring-[#3B5A4C] hover:text-tg-text-hint'
                          )}
                        >
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-1">
                            <span
                              className={clsx(
                                'inline-flex h-[17px] items-center whitespace-nowrap rounded-full px-1.5 text-[8.5px] font-extrabold uppercase tracking-[0.05em]',
                                style.pill
                              )}
                            >
                              {style.label}
                            </span>
                            {ts && (
                              <button
                                type="button"
                                onClick={() => handleOpenTimesheetDay(selectedKey)}
                                title="Open this day in Timesheet"
                                className={clsx(
                                  'inline-flex h-[17px] items-center gap-[3px] whitespace-nowrap rounded-full px-1.5 text-[8.5px] font-bold transition-transform active:scale-95',
                                  ts.kind === 'warn'
                                    ? 'bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-500/30'
                                    : 'bg-sky-400/15 text-sky-300 ring-1 ring-inset ring-sky-400/25'
                                )}
                              >
                                {ts.kind === 'warn' ? (
                                  <AlertTriangle className="h-[9px] w-[9px]" strokeWidth={2.4} />
                                ) : (
                                  <Check className="h-[9px] w-[9px]" strokeWidth={3} />
                                )}
                                {ts.label}
                              </button>
                            )}
                          </div>

                          <div
                            className={clsx(
                              'break-words text-[13px] font-bold leading-[1.35] tracking-[-0.008em] text-tg-text',
                              evt.completed && 'line-through'
                            )}
                          >
                            {evt.title}
                          </div>

                          {spanText && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#7C9789]">
                              <CalendarIcon className="h-2.5 w-2.5 shrink-0" />
                              {spanText}
                            </div>
                          )}

                          {evt.source === 'github' && evt.sourceUrl && (
                            <a
                              href={evt.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex max-w-full items-center gap-1 text-[10.5px] font-semibold text-violet-300/80 transition-colors hover:text-violet-200"
                            >
                              <span className="truncate">{gitLabel || 'Open on GitHub'}</span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          )}
                          {evt.source === 'github' && !evt.sourceUrl && gitLabel && (
                            <div className="mt-1 truncate text-[10.5px] font-semibold text-violet-300/80">{gitLabel}</div>
                          )}
                          {evt.category === 'erp' && (
                            <div className="mt-1 text-[10.5px] font-semibold text-indigo-300/75">Synced from ERP Bank</div>
                          )}
                          {ts?.kind === 'warn' && ts.note && (
                            <div className="mt-1 text-[10px] font-semibold leading-snug text-[#F6CE82]">{ts.note}</div>
                          )}
                        </div>
                          </div>

                          {isLocal && (
                            <div className="flex shrink-0 snap-end snap-always items-stretch gap-1 pl-1.5">
                              <button
                                type="button"
                                onClick={() => openEditScreen(evt)}
                                aria-label="Edit event"
                                title="Edit event"
                                className="flex w-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-500/15 text-emerald-200 ring-1 ring-inset ring-emerald-400/25 transition-transform active:scale-95"
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={2.2} />
                                <span className="text-[10px] font-bold">Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEvent(evt.id)}
                                aria-label="Delete event"
                                title="Delete event"
                                className="flex w-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-rose-500/15 text-rose-200 ring-1 ring-inset ring-rose-400/25 transition-transform active:scale-95"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={2.2} />
                                <span className="text-[10px] font-bold">Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => openAddScreen(nextSlot)}
                className="mt-0.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-[13px] bg-tg-bg-secondary/45 text-[11.5px] font-semibold text-tg-text-secondary ring-1 ring-inset ring-tg-border/75 transition-transform active:scale-[0.985]"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-300" strokeWidth={2.4} />
                Add event
              </button>
            </>
          )}

          {showCare && (
            <div className="mt-1.5 rounded-[18px] bg-tg-bg-secondary/60 px-3 pb-2.5 pt-[11px] ring-1 ring-inset ring-tg-border/85">
              <div className="flex items-center justify-between">
                <span className="text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-tg-text-hint">
                  Habits &amp; saving
                </span>
                <button
                  type="button"
                  onClick={() => router.push('/habits')}
                  className="text-[11px] font-semibold text-emerald-300 active:scale-95"
                >
                  Open Plan
                </button>
              </div>

              {habits.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {habits.map((h) => {
                    const done = h.completedDates.includes(selectedKey);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => toggleHabitDate(h.id, selectedKey)}
                        aria-pressed={done}
                        className={clsx(
                          'inline-flex h-[27px] items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition-transform active:scale-[0.97]',
                          done
                            ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-inset ring-emerald-400/30'
                            : 'bg-tg-bg-secondary/85 text-[#B9D2C5] ring-1 ring-inset ring-tg-border/90'
                        )}
                      >
                        {done ? (
                          <Check className="h-2.5 w-2.5 text-emerald-200" strokeWidth={3} />
                        ) : (
                          <Circle className="h-2.5 w-2.5 text-tg-text-hint" strokeWidth={2.4} />
                        )}
                        <span className="max-w-[140px] truncate">{h.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {savingGoals.length > 0 && (
                <div
                  className={clsx(
                    'flex justify-between gap-2 text-[10px] text-tg-text-secondary',
                    habits.length > 0 ? 'mt-2 border-t border-tg-border/75 pt-2' : 'mt-2'
                  )}
                >
                  <span>
                    Saved on {format(selectedDate, 'EEE d MMM')}:{' '}
                    <b className="font-bold tabular-nums text-emerald-300">${savedOnDay.toLocaleString()}</b>
                  </span>
                  <span>
                    Daily target{' '}
                    <b className="font-bold tabular-nums text-emerald-300">
                      ${Number.isInteger(dailyTarget) ? dailyTarget.toLocaleString() : dailyTarget.toFixed(2)}/day
                    </b>
                  </span>
                </div>
              )}
            </div>
          )}

    </>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-tg-bg select-none xl:flex-row">
      <div className="mx-auto flex h-full w-full max-w-2xl min-w-0 flex-col overflow-hidden xl:mx-0 xl:max-w-none xl:flex-1">
        {/* Header */}
        <header className="safe-top grid shrink-0 grid-cols-[1fr_auto_1fr] items-center px-3.5 pb-1.5 pt-1 xl:hidden">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => handleSyncGithubAndErp()}
              title="Sync GitHub & ERP"
              aria-label="Sync GitHub and ERP"
              className={clsx(
                'grid h-8 w-8 place-items-center rounded-full bg-tg-bg-secondary text-[#9DB8AA] ring-1 ring-inset ring-tg-border/90 transition-transform active:scale-95',
                isSyncing && 'pointer-events-none opacity-60'
              )}
            >
              <RefreshCw className={clsx('h-[15px] w-[15px]', isSyncing && 'animate-spin text-emerald-300')} />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleView}
            aria-label="Switch between week strip and month grid"
            aria-expanded={view === 'month'}
            className="flex min-w-0 items-center justify-center gap-1 whitespace-nowrap text-center text-[17.5px] font-extrabold tracking-[-0.015em] text-tg-text"
          >
            <span className="truncate">{monthLabel}</span>
            <ChevronDown
              className={clsx('h-3.5 w-3.5 shrink-0 text-tg-text opacity-70 transition-transform duration-200', view === 'month' && 'rotate-180')}
              strokeWidth={2.4}
            />
          </button>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={openErpBank}
              title="ERP Bank & Transactions Ledger"
              aria-label="Open ERP Bank"
              className="grid h-8 w-8 place-items-center rounded-full bg-tg-bg-secondary text-[#9DB8AA] ring-1 ring-inset ring-tg-border/90 transition-transform active:scale-95"
            >
              <Landmark className="h-[15px] w-[15px]" />
            </button>
            <button
              type="button"
              onClick={() => openAddScreen('09:00')}
              title="Add event"
              aria-label="Add event"
              className="grid h-8 w-8 place-items-center rounded-full bg-[linear-gradient(180deg,#129C71,#0B7E59)] text-white transition-transform active:scale-95"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} />
            </button>
          </div>
        </header>

        {/* Desktop header */}
        <div className="hidden shrink-0 flex-col gap-3 px-7 pb-4 pt-5 xl:flex">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="whitespace-nowrap text-[22px] font-extrabold tracking-[-0.02em] text-tg-text">Calendar</h1>
              <p className="truncate text-[12.5px] text-tg-text-secondary">Events from chats, GitHub &amp; ERP in one view</p>
            </div>
            <button
              type="button"
              onClick={() => openAddScreen('09:00')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[11px] bg-[linear-gradient(180deg,#129C71,#0B7E59)] px-4 text-[13px] font-bold text-white transition-transform active:scale-95"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} />
              Add event
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepNav(-1)}
                aria-label="Previous month"
                title="Previous month"
                className="grid h-8 w-8 place-items-center rounded-[10px] bg-tg-bg-secondary text-tg-text-secondary ring-1 ring-inset ring-tg-border/60 transition-colors hover:bg-tg-surface hover:text-tg-text"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <div className="min-w-[132px] text-center text-[14.5px] font-bold text-tg-text">
                {format(currentMonth, 'MMMM yyyy')}
              </div>
              <button
                type="button"
                onClick={() => stepNav(1)}
                aria-label="Next month"
                title="Next month"
                className="grid h-8 w-8 place-items-center rounded-[10px] bg-tg-bg-secondary text-tg-text-secondary ring-1 ring-inset ring-tg-border/60 transition-colors hover:bg-tg-surface hover:text-tg-text"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={handleToday}
                disabled={desktopAtToday}
                className={clsx(
                  'ml-1.5 h-8 shrink-0 rounded-[10px] px-3 text-[12.5px] font-semibold transition-colors',
                  desktopAtToday
                    ? 'cursor-default text-tg-text-hint'
                    : 'bg-tg-blue/15 text-tg-text ring-1 ring-inset ring-tg-blue/30 hover:bg-tg-blue/20'
                )}
              >
                Today
              </button>
            </div>
            <span className="flex-1" />
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => handleSyncGithubAndErp()}
              title="Sync GitHub & ERP"
              className={clsx(
                'inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-tg-bg-secondary px-3 text-[12.5px] font-semibold text-tg-text-secondary ring-1 ring-inset ring-tg-border/60 transition-colors hover:bg-tg-surface hover:text-tg-text',
                isSyncing && 'pointer-events-none opacity-60'
              )}
            >
              <RefreshCw className={clsx('h-[14px] w-[14px]', isSyncing && 'animate-spin')} />
              {isSyncing ? 'Syncing…' : 'Sync'}
            </button>
            <button
              type="button"
              onClick={openErpBank}
              title="ERP Bank & Transactions Ledger"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-tg-bg-secondary px-3 text-[12.5px] font-semibold text-tg-text-secondary ring-1 ring-inset ring-tg-border/60 transition-colors hover:bg-tg-surface hover:text-tg-text"
            >
              <Landmark className="h-[14px] w-[14px]" />
              ERP Bank
            </button>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex shrink-0 items-center justify-between gap-1.5 px-3.5 pb-1.5 xl:hidden">
          <div className="flex items-center gap-1.5">
            {view === 'month' && (
              <>
                <button
                  type="button"
                  onClick={() => stepNav(-1)}
                  aria-label="Previous month"
                  title="Previous month"
                  className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-tg-bg-secondary text-[#8FB7A6] ring-1 ring-inset ring-tg-border/90 transition-transform active:scale-95"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  onClick={() => stepNav(1)}
                  aria-label="Next month"
                  title="Next month"
                  className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-tg-bg-secondary text-[#8FB7A6] ring-1 ring-inset ring-tg-border/90 transition-transform active:scale-95"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleToday}
            disabled={atToday}
            className={clsx(
              'h-7 shrink-0 rounded-full px-2.5 text-[11px] font-bold transition-transform',
              atToday
                ? 'cursor-default bg-transparent text-tg-text-hint'
                : 'bg-emerald-500/20 text-emerald-200 ring-1 ring-inset ring-emerald-400/25 active:scale-95'
            )}
          >
            Today
          </button>
        </div>

        {/* Day strip: horizontally scrollable */}
        {view === 'week' && (
          <div
            ref={stripRef}
            className="relative flex shrink-0 gap-1.5 overflow-x-auto scrollbar-hide px-3.5 pb-2 xl:hidden"
          >
            {stripDates.map((day) => {
              const iso = isoDate(day);
              const dow = day.getDay();
              const isSel = iso === selectedKey;
              const isTod = iso === todayKey;
              const isWknd = dow === 0 || dow === 6;
              return (
                <button
                  key={iso}
                  data-day={iso}
                  type="button"
                  onClick={() => selectDay(day)}
                  aria-label={format(day, 'EEEE, d MMMM')}
                  aria-pressed={isSel}
                  className={clsx(
                    'flex w-[46px] shrink-0 flex-col items-center gap-0.5 rounded-2xl pb-1.5 pt-1.5 transition-colors',
                    isSel
                      ? 'bg-[linear-gradient(180deg,rgba(18,156,113,0.28),rgba(18,156,113,0.12))] ring-1 ring-inset ring-emerald-400/30'
                      : 'hover:bg-tg-bg-secondary/45'
                  )}
                >
                  <span
                    className={clsx(
                      'text-[9px] font-extrabold uppercase leading-tight tracking-[0.08em]',
                      isSel ? 'text-emerald-200' : isTod ? 'text-emerald-400' : isWknd ? 'text-[#B08F4E]' : 'text-tg-text-hint'
                    )}
                  >
                    {WD_SINGLE[dow]}
                  </span>
                  <span
                    className={clsx(
                      'grid h-[30px] w-[30px] place-items-center rounded-full text-[15.5px] font-extrabold tabular-nums tracking-[-0.01em]',
                      isSel
                        ? 'bg-[linear-gradient(180deg,#129C71,#0B7E59)] text-white'
                        : isTod
                          ? 'text-emerald-100 ring-[1.5px] ring-inset ring-emerald-400/55'
                          : 'text-tg-text'
                    )}
                  >
                    {day.getDate()}
                  </span>
                  <span className="flex h-1 items-center justify-center gap-[2.5px]">
                    {dotsFor(iso).map((c) => (
                      <span key={c} className={clsx('h-1 w-1 rounded-full', categoryStyle(c).dot)} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Month grid (mobile / tablet) */}
        {view === 'month' && (
          <div className="shrink-0 px-[13px] pb-2 xl:hidden">
            <div className="rounded-[20px] bg-tg-bg-secondary/60 px-2 pb-2.5 pt-2 ring-1 ring-inset ring-tg-border/85">
              <div className="mb-px grid grid-cols-7 text-center">
                {WD_MON_FIRST.map((w, i) => (
                  <span key={i} className="py-[3px] text-[9.5px] font-extrabold tracking-[0.06em] text-tg-text-hint">
                    {w}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {calendarDays.map((day) => {
                  const iso = isoDate(day);
                  const inMonth = isSameMonth(day, currentMonth);
                  const isSel = iso === selectedKey;
                  const isTod = iso === todayKey;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => selectDay(day)}
                      aria-label={format(day, 'EEEE, d MMMM')}
                      aria-pressed={isSel}
                      className="flex flex-col items-center gap-px rounded-xl pb-1 pt-[3px]"
                    >
                      <span
                        className={clsx(
                          'grid h-[29px] w-[29px] place-items-center rounded-full text-[12.5px] font-bold tabular-nums',
                          isSel
                            ? 'bg-[linear-gradient(180deg,#129C71,#0B7E59)] text-white'
                            : isTod
                              ? 'text-emerald-100 ring-[1.5px] ring-inset ring-emerald-400/55'
                              : inMonth
                                ? 'text-tg-text'
                                : 'text-[#3A5246]'
                        )}
                      >
                        {day.getDate()}
                      </span>
                      <span className={clsx('flex h-1 items-center justify-center gap-[2.5px]', !inMonth && 'opacity-35')}>
                        {dotsFor(iso).map((c) => (
                          <span key={c} className={clsx('h-1 w-1 rounded-full', categoryStyle(c).dot)} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Month grid (desktop): event chips inside each day cell */}
        <div className="hidden xl:mx-7 xl:mb-5 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col xl:rounded-[18px] xl:border xl:border-tg-border/30 xl:bg-tg-bg-secondary/40 xl:px-3.5 xl:pb-3 xl:pt-3">
          <div className="mb-2 grid grid-cols-7 gap-1.5 px-0.5">
            {WD_MON_FIRST.map((w, i) => (
              <span key={i} className="pl-2 text-[10.5px] font-bold uppercase tracking-[0.07em] text-tg-text-hint">
                {w}
              </span>
            ))}
          </div>
          <div
            className="grid min-h-0 flex-1 grid-cols-7 gap-1.5"
            style={{ gridTemplateRows: `repeat(${Math.max(5, calendarDays.length / 7)}, minmax(0, 1fr))` }}
          >
            {calendarDays.map((day) => {
              const iso = isoDate(day);
              const inMonth = isSameMonth(day, currentMonth);
              const isSel = iso === selectedKey;
              const isTod = iso === todayKey;
              const dow = day.getDay();
              const isWknd = dow === 0 || dow === 6;
              const dayEvts = eventsByDay.get(iso) || [];
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => selectDay(day)}
                  aria-label={format(day, 'EEEE, d MMMM')}
                  aria-pressed={isSel}
                  className={clsx(
                    'flex min-h-0 min-w-0 flex-col gap-1 overflow-hidden rounded-[12px] border p-1.5 text-left transition-colors',
                    isSel
                      ? 'border-tg-blue/60 bg-tg-blue/[0.07]'
                      : 'border-tg-border/40 bg-tg-surface/40 hover:border-tg-border/80',
                    !inMonth && 'opacity-35'
                  )}
                >
                  <span className="flex shrink-0 items-center justify-between gap-1 leading-none">
                    <span
                      className={clsx(
                        'grid h-[21px] min-w-[21px] place-items-center rounded-full px-1 text-[12px] font-bold tabular-nums',
                        isTod
                          ? 'bg-tg-blue text-white'
                          : isSel
                            ? 'text-tg-blue'
                            : isWknd
                              ? 'text-[#F2C15E]'
                              : 'text-tg-text'
                      )}
                    >
                      {day.getDate()}
                    </span>
                    {dayEvts.length > 2 && (
                      <span className="pr-0.5 text-[10px] font-semibold text-tg-text-hint">+{dayEvts.length - 2}</span>
                    )}
                  </span>
                  {dayEvts.slice(0, 2).map((evt) => (
                    <span
                      key={evt.id}
                      className={clsx(
                        'flex min-w-0 shrink-0 items-center gap-1 overflow-hidden rounded-[5px] border-l-2 bg-tg-bg-secondary/85 px-1.5 py-[2px] text-[10px] font-semibold leading-[1.4] text-tg-text',
                        CATEGORY_CHIP_BORDER[evt.category] ?? 'border-l-sky-400',
                        evt.completed && 'opacity-55'
                      )}
                    >
                      <span className="shrink-0 text-[9.5px] tabular-nums text-tg-text-secondary">{evt.time}</span>
                      <span className={clsx('min-w-0 flex-1 truncate', evt.completed && 'line-through')}>
                        {evt.title}
                      </span>
                    </span>
                  ))}
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter chips */}
        <div className="flex shrink-0 gap-1.5 overflow-x-auto scrollbar-hide px-3.5 pb-2 xl:hidden">
          {FILTER_OPTIONS.map((f) => {
            const on = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                aria-pressed={on}
                className={clsx(
                  'inline-flex h-[27px] shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition-transform active:scale-[0.97]',
                  on
                    ? 'bg-emerald-500/25 text-[#EAF7F1] ring-1 ring-inset ring-emerald-400/30'
                    : 'bg-tg-bg-secondary/85 text-[#B9D2C5] ring-1 ring-inset ring-tg-border/90'
                )}
              >
                {f.id !== 'all' && <span className={clsx('h-1.5 w-1.5 rounded-full', categoryStyle(f.id).dot)} />}
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Agenda (mobile / tablet) */}
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide px-3.5 pb-6 xl:hidden">
          {agendaContent}
        </div>


        {/* ERP Bank Transactions Modal */}
        {bankModalOpen && (
          <Suspense fallback={null}>
            <BankTransactionsModal
              open={bankModalOpen}
              onClose={() => setBankModalOpen(false)}
              onSyncToCalendar={handleSyncBankToCalendar}
            />
          </Suspense>
        )}
      </div>

        {/* Desktop day panel */}
        <aside className="hidden w-[340px] shrink-0 flex-col border-l border-tg-border/25 xl:flex">
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide px-[18px] pb-5 pt-[22px]">
            <div className="mb-4 flex flex-wrap gap-1.5">
              {FILTER_OPTIONS.map((f) => {
                const on = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    aria-pressed={on}
                    className={clsx(
                      "inline-flex h-[27px] shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition-colors",
                      on
                        ? "bg-tg-blue/20 text-tg-text ring-1 ring-inset ring-tg-blue/30"
                        : "bg-tg-bg-secondary/85 text-tg-text-secondary ring-1 ring-inset ring-tg-border/60 hover:text-tg-text"
                    )}
                  >
                    {f.id !== "all" && <span className={clsx("h-1.5 w-1.5 rounded-full", categoryStyle(f.id).dot)} />}
                    {f.label}
                  </button>
                );
              })}
            </div>
            {agendaContent}
            {upcomingEvents.length > 0 && (
              <div className="mt-5">
                <div className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.09em] text-tg-text-hint">Upcoming</div>
                <div className="flex flex-col gap-1.5">
                  {upcomingEvents.map((evt) => {
                    const d = parseIsoDate(evt.date);
                    if (!d) return null;
                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => selectDay(d)}
                        className="flex w-full items-center gap-2.5 rounded-[12px] border border-transparent px-2.5 py-2 text-left transition-colors hover:border-tg-border/60 hover:bg-tg-surface"
                      >
                        <span className="flex h-[42px] w-[42px] shrink-0 flex-col items-center justify-center rounded-[11px] border border-tg-border/50 bg-tg-surface leading-[1.05]">
                          <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-tg-text-hint">
                            {format(d, "MMM")}
                          </span>
                          <span className="text-[14px] font-extrabold text-tg-text">{d.getDate()}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-semibold text-tg-text">{evt.title}</span>
                          <span className="mt-0.5 block text-[11px] text-tg-text-secondary">
                            {evt.time} · {format(d, "EEE")}
                          </span>
                        </span>
                        <span
                          className={clsx("h-[26px] w-[3px] shrink-0 rounded-full", categoryStyle(evt.category).dot)}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="mt-5 flex gap-2.5 rounded-[13px] border border-dashed border-tg-blue/35 bg-tg-blue/[0.07] px-3.5 py-3 text-[12px] leading-[1.5] text-tg-text-secondary">
              <RefreshCw className="mt-0.5 h-[15px] w-[15px] shrink-0 text-tg-blue" />
              <span>
                Synced with GitHub &amp; ERP{lastSyncLabel ? ` · last sync ${lastSyncLabel}` : ""}.
              </span>
            </div>
          </div>
        </aside>
    </div>
  );
}
