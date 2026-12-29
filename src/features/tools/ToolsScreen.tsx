'use client';
import { useEffect, useMemo, useState } from 'react';
import { Search, X, SlidersHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAppManagerStore } from '@/store/appManager.store';
import { useHabitSavingStore } from '@/store/habitSaving.store';
import { useNotesStore } from '@/store/notes.store';

interface ToolAppItem {
  id: string;
  name: string;
  khmerName: string;
  iconSrc: string;
  hoverColor: string;
  route: string;
}

export const TOOLS_APPS: ToolAppItem[] = [
  {
    id: 'music',
    name: 'Music',
    khmerName: 'តន្ត្រី',
    iconSrc: '/icons/music.svg',
    hoverColor: 'group-hover:text-rose-500',
    route: '/music',
  },
  {
    id: 'drive',
    name: 'Cloud Drive',
    khmerName: 'ថាសផ្ទុក Cloud',
    iconSrc: '/icons/cloud-drive.png',
    hoverColor: 'group-hover:text-amber-500',
    route: '/drive',
  },
  {
    id: 'planner',
    name: 'Planner',
    khmerName: 'ផែនការគោលដៅ',
    iconSrc: '/icons/planner.svg',
    hoverColor: 'group-hover:text-tg-blue',
    route: '/planner',
  },
  {
    id: 'autochat',
    name: 'Auto Chat',
    khmerName: 'ផ្ញើសារស្វ័យប្រវត្តិ',
    iconSrc: '/icons/auto-chat.svg',
    hoverColor: 'group-hover:text-sky-500',
    route: '/autochat',
  },
  {
    id: 'habits',
    name: 'Habit & Saving',
    khmerName: 'ទម្លាប់ & សន្សំ',
    iconSrc: '/icons/habit-saving.jpg',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/habits',
  },
  {
    id: 'fitness',
    name: 'Fitness',
    khmerName: 'កាយសម្បទា',
    iconSrc: '/icons/fitness.jpg',
    hoverColor: 'group-hover:text-tg-blue',
    route: '/fitness',
  },
  {
    id: 'notes',
    name: 'Notes',
    khmerName: 'កំណត់ត្រា',
    iconSrc: '/icons/notes.jpg',
    hoverColor: 'group-hover:text-amber-500',
    route: '/notes',
  },
  {
    id: 'books',
    name: 'My Book',
    khmerName: 'សៀវភៅខ្ញុំ',
    iconSrc: '/icons/books.jpg',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/books',
  },
  {
    id: 'nchads-contacts',
    name: 'NCHADS',
    khmerName: 'លេខទំនាក់ទំនង',
    iconSrc: '/icons/nchads-contacts.jpg',
    hoverColor: 'group-hover:text-blue-500',
    route: '/nchads-contacts',
  },
  {
    id: 'timesheet',
    name: 'Timesheet',
    khmerName: 'តារាងម៉ោងប្រចាំខែ',
    iconSrc: '/icons/timesheet.svg',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/timesheet',
  },
  {
    id: 'preart',
    name: 'PreART',
    khmerName: 'ប្រព័ន្ធ PreART',
    iconSrc: 'https://img.icons8.com/3d-fluency/94/hospital.png',
    hoverColor: 'group-hover:text-orange-500',
    route: '/preart',
  },
  {
    id: 'ai',
    name: 'Ask AI',
    khmerName: 'សួរ AI',
    iconSrc: '/icons/ask-ai-clay.jpg',
    hoverColor: 'group-hover:text-blue-500',
    route: '/ask-ai',
  },
  {
    id: 'ai-call',
    name: 'AI Call',
    khmerName: 'ការខល AI',
    iconSrc: '/icons/ai-brain.png',
    hoverColor: 'group-hover:text-rose-500',
    route: '/ai/call',
  },
  {
    id: 'ai-translate',
    name: 'AI Translate',
    khmerName: 'បកប្រែ & អក្ខរាវិរុទ្ធ',
    iconSrc: '/avatars/grammarpolice.png',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/ai/translate',
  },
  {
    id: 'voice-transcribe',
    name: 'Voice Transcribe',
    khmerName: 'សំឡេង ➔ អត្ថបទ',
    iconSrc: '/icons/voice-transcribe.png',
    hoverColor: 'group-hover:text-blue-500',
    route: '/transcribe',
  },
  {
    id: 'spending',
    name: 'Spending',
    khmerName: 'ចំណាយប្រចាំខែ',
    iconSrc: '/icons/spending.svg',
    hoverColor: 'group-hover:text-blue-500',
    route: '/spending',
  },
  {
    id: 'bank',
    name: 'Bank App',
    khmerName: 'ធនាគារ & ERP',
    iconSrc: '/icons/bank-app.svg',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/erp',
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    khmerName: 'Antigravity Remote',
    iconSrc: '/icons/antigravity.png',
    hoverColor: 'group-hover:text-purple-500',
    route: '/antigravity',
  },
  {
    id: 'camera',
    name: 'AI Camera',
    khmerName: 'ស្ទូឌីយោថតរូប AI',
    iconSrc: '/icons/ai-camera.png',
    hoverColor: 'group-hover:text-sky-500',
    route: '/camera',
  },
  {
    id: 'photos',
    name: 'Photos',
    khmerName: 'រូបថត',
    iconSrc: '/icons/photos.svg',
    hoverColor: 'group-hover:text-rose-500',
    route: '/photos',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    khmerName: 'យូធូប',
    iconSrc: '/icons/youtube.svg',
    hoverColor: 'group-hover:text-red-500',
    route: '/youtube',
  },
  {
    id: 'dailymotion',
    name: 'Dailymotion',
    khmerName: 'ដេលីម៉ូសិន',
    iconSrc: '/icons/dailymotion.svg',
    hoverColor: 'group-hover:text-[#0066dc]',
    route: '/dailymotion',
  },
  {
    id: 'store',
    name: 'Store',
    khmerName: 'ហាងទំនិញ',
    iconSrc: '/icons/store-app-clay.jpg',
    hoverColor: 'group-hover:text-tg-blue',
    route: '/store',
  },
  {
    id: 'missions',
    name: 'Missions',
    khmerName: 'បេសកកម្ម',
    iconSrc: '/icons/missions-app-clay.jpg',
    hoverColor: 'group-hover:text-tg-blue',
    route: '/missions',
  },
];

const DAILY_QUOTES = [
  'ភាពជោគជ័យកើតចេញពីការខិតខំប្រឹងប្រែងតូចៗជារៀងរាល់ថ្ងៃ។',
  'ការងារល្អបំផុត គឺការងារដែលធ្វើដោយយកចិត្តទុកដាក់ និងទៀងទាត់។',
  'រក្សាទម្លាប់ល្អថ្ងៃនេះ ដើម្បីអនាគតកាន់តែប្រសើរ។',
  'Small consistent steps every day build extraordinary results.',
  'Focus on progress, not perfection.',
];

export default function ToolsScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [dailyQuote] = useState(
    () => DAILY_QUOTES[Math.floor(Math.random() * DAILY_QUOTES.length)]
  );
  const disabledApps = useAppManagerStore((s) => s.disabledApps);
  const customIcons = useAppManagerStore((s) => s.customIcons);

  const habits = useHabitSavingStore((s) => s.habits);
  const notes = useNotesStore((s) => s.notes);
  const [missions, setMissions] = useState<{ createdAt?: number }[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('tg_missions_v1');
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      setMissions(Array.isArray(parsed) ? (parsed as { createdAt?: number }[]) : []);
    } catch {
      // ignore
    }
  }, []);

  const weekActivity = useMemo(() => {
    const dayMs = 86_400_000;
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    const keyOf = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base.getTime() - (6 - i) * dayMs);
      const key = keyOf(d);
      const start = d.getTime();
      const end = start + dayMs;
      const notesCount = notes.filter((n) => {
        const t = Date.parse(n.createdAt);
        return t >= start && t < end;
      }).length;
      const habitCount = habits.reduce(
        (sum, h) => sum + h.completedDates.filter((k) => k === key).length,
        0
      );
      const missionCount = missions.filter(
        (m) => typeof m.createdAt === 'number' && m.createdAt >= start && m.createdAt < end
      ).length;
      return {
        key,
        label: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
        value: notesCount + habitCount + missionCount,
        isToday: i === 6,
      };
    });
    return { days, max: Math.max(1, ...days.map((d) => d.value)) };
  }, [notes, habits, missions]);

  const filteredApps = useMemo(() => {
    const visible = TOOLS_APPS.filter((a) => !disabledApps.includes(a.id));
    if (!searchQuery.trim()) return visible;
    const q = searchQuery.toLowerCase();
    return visible.filter(
      (app) =>
        app.name.toLowerCase().includes(q) ||
        app.khmerName.toLowerCase().includes(q) ||
        app.id.toLowerCase().includes(q) ||
        (app.id === 'bank' && ('erp'.includes(q) || 'finance'.includes(q) || 'ledger'.includes(q))) ||
        (app.id === 'music' && ('song'.includes(q) || 'audio'.includes(q) || 'player'.includes(q) || 'podcast'.includes(q))) ||
        (app.id === 'drive' && ('cloud'.includes(q) || 'storage'.includes(q) || 'channel'.includes(q) || 'file'.includes(q))) ||
        (app.id === 'planner' && ('goal'.includes(q) || 'task'.includes(q) || 'plan'.includes(q) || 'schedule'.includes(q) || 'calendar'.includes(q))) ||
        (app.id === 'autochat' && ('message'.includes(q) || 'send'.includes(q) || 'schedule'.includes(q) || 'chat'.includes(q) || 'auto'.includes(q))) ||
        (app.id === 'fitness' && ('gym'.includes(q) || 'workout'.includes(q) || 'exercise'.includes(q) || 'home'.includes(q) || 'training'.includes(q))) ||
        (app.id === 'timesheet' && ('timesheet'.includes(q) || 'attendance'.includes(q) || 'monthly'.includes(q) || 'nchads'.includes(q) || 'time'.includes(q) || 'sheet'.includes(q) || 'work'.includes(q) || 'excel'.includes(q) || 'pdf'.includes(q))) ||
        (app.id === 'ai-call' && ('voice'.includes(q) || 'companion'.includes(q) || 'speak'.includes(q) || 'bopha'.includes(q))) ||
        (app.id === 'ai-translate' && ('khmer'.includes(q) || 'grammar'.includes(q) || 'language'.includes(q) || 'translate'.includes(q))) ||
        (app.id === 'voice-transcribe' && ('voice'.includes(q) || 'audio'.includes(q) || 'record'.includes(q) || 'speech'.includes(q) || 'transcribe'.includes(q)))
    );
  }, [searchQuery, disabledApps]);

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 md:pb-6 select-none">
      {/* ── Top Header (Exact Match to AI Screen Top Bar) ── */}
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 sticky top-0 bg-tg-bg/95 backdrop-blur-xl z-20">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl overflow-hidden shrink-0 border border-tg-border/20 flex items-center justify-center bg-tg-surface p-1 ">
              <img
                src="/icons/tool-gear.png"
                alt="Tools Hub"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-tg-text text-[19px] font-bold tracking-tight leading-tight">
                  Tools
                </h1>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-tg-blue/15 text-tg-blue">
                  Hub
                </span>
              </div>
              <p className="text-[11px] text-tg-text-hint font-medium">
                Telegram Tools, Mini Apps & Services
              </p>
            </div>
          </div>

          <button
            onClick={() => router.push('/settings')}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/40 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-all "
            aria-label="Settings"
            title="Configure Tools"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* ── Search Bar ── */}
        <div className="relative">
          <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tools & apps..."
            className="w-full bg-tg-surface border border-tg-border/30 rounded-xl pl-9 pr-8 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ── App Launcher Grid ── */}
      <div className="p-4 w-full space-y-4">
        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-tg-text">Today Overview</span>
            <span className="text-[11px] text-tg-text-secondary">
              {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
          </div>
          <p className="text-[11px] italic leading-relaxed text-tg-text-secondary border-l-2 border-tg-blue/40 pl-2.5">
            “{dailyQuote}”
          </p>
          <div className="flex items-stretch">
            <button
              type="button"
              onClick={() => router.push('/missions')}
              className="flex-1 text-left active:opacity-70 transition-opacity"
            >
              <p className="text-[10px] text-tg-text-secondary">Missions</p>
              <p className="text-lg font-semibold leading-tight text-tg-text tabular-nums">{missions.length}</p>
            </button>
            <div className="w-px bg-tg-border/15 mx-3" />
            <button
              type="button"
              onClick={() => router.push('/habits')}
              className="flex-1 text-left active:opacity-70 transition-opacity"
            >
              <p className="text-[10px] text-tg-text-secondary">Habits</p>
              <p className="text-lg font-semibold leading-tight text-tg-text tabular-nums">{habits.length}</p>
            </button>
            <div className="w-px bg-tg-border/15 mx-3" />
            <button
              type="button"
              onClick={() => router.push('/notes')}
              className="flex-1 text-left active:opacity-70 transition-opacity"
            >
              <p className="text-[10px] text-tg-text-secondary">Notes</p>
              <p className="text-lg font-semibold leading-tight text-tg-text tabular-nums">
                {notes.filter((n) => !n.archived).length}
              </p>
            </button>
          </div>
          <div aria-label="Activity in the last 7 days" className="flex items-end gap-1.5 h-12 pt-1">
            {weekActivity.days.map((d) => (
              <div key={d.key} className="flex-1 flex flex-col justify-end h-full" title={`${d.value} activities`}>
                <div
                  className={`w-full rounded-[3px] ${d.isToday ? 'bg-tg-blue' : 'bg-tg-blue/25'}`}
                  style={{ height: `${Math.max(d.value ? 12 : 4, (d.value / weekActivity.max) * 100)}%` }}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 text-[9px] text-tg-text-hint">
            {weekActivity.days.map((d) => (
              <span
                key={d.key}
                className={`flex-1 text-center ${d.isToday ? 'font-semibold text-tg-text' : ''}`}
              >
                {d.label}
              </span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-y-6 gap-x-2">
          {filteredApps.map((app) => (
            <button
              key={app.id}
              onClick={() => {
                if (typeof window !== 'undefined') sessionStorage.setItem('tg_nav_origin', 'tools');
                router.push(app.route);
              }}
              className="flex flex-col items-center text-center group active:scale-95 transition-transform focus:outline-none"
            >
              <div className="relative h-[74px] w-[74px] flex items-center justify-center rounded-[22px] bg-tg-surface p-3  transition-transform group-hover:scale-[1.04]">
                <img
                  src={customIcons[app.id] || app.iconSrc}
                  alt={app.name}
                  className="h-full w-full rounded-[15px] object-contain"
                />
              </div>

              <span
                className={`mt-2 text-[13px] font-semibold leading-tight text-tg-text ${app.hoverColor} transition-colors`}
              >
                {app.name}
              </span>
              <span className="mt-0.5 text-[11px] font-medium leading-tight text-tg-text-hint">
                {app.khmerName}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
