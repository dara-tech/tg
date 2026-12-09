'use client';
import { useState, useMemo } from 'react';
import { Search, X, SlidersHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAppManagerStore } from '@/store/appManager.store';

interface ToolAppItem {
  id: string;
  name: string;
  khmerName: string;
  iconSrc: string;
  hoverBorder: string;
  hoverColor: string;
  route: string;
}

export const TOOLS_APPS: ToolAppItem[] = [
  {
    id: 'music',
    name: 'Music',
    khmerName: 'តន្ត្រី',
    iconSrc: '/icons/music.svg',
    hoverBorder: 'group-hover:border-rose-500/50',
    hoverColor: 'group-hover:text-rose-500',
    route: '/music',
  },
  {
    id: 'drive',
    name: 'Cloud Drive',
    khmerName: 'ថាសផ្ទុក Cloud',
    iconSrc: '/icons/cloud-drive.png',
    hoverBorder: 'group-hover:border-amber-400/50',
    hoverColor: 'group-hover:text-amber-500',
    route: '/drive',
  },
  {
    id: 'habits',
    name: 'Habit & Saving',
    khmerName: 'ទម្លាប់ & សន្សំ',
    iconSrc: '/icons/habit-saving.jpg',
    hoverBorder: 'group-hover:border-emerald-400/50',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/habits',
  },
  {
    id: 'notes',
    name: 'Notes',
    khmerName: 'កំណត់ត្រា',
    iconSrc: '/icons/notes.jpg',
    hoverBorder: 'group-hover:border-amber-400/50',
    hoverColor: 'group-hover:text-amber-500',
    route: '/notes',
  },
  {
    id: 'books',
    name: 'My Book',
    khmerName: 'សៀវភៅខ្ញុំ',
    iconSrc: '/icons/books.jpg',
    hoverBorder: 'group-hover:border-emerald-400/50',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/books',
  },
  {
    id: 'nchads-contacts',
    name: 'NCHADS',
    khmerName: 'លេខទំនាក់ទំនង',
    iconSrc: '/icons/nchads-contacts.jpg',
    hoverBorder: 'group-hover:border-blue-400/50',
    hoverColor: 'group-hover:text-blue-500',
    route: '/nchads-contacts',
  },
  {
    id: 'preart',
    name: 'PreART',
    khmerName: 'ប្រព័ន្ធ PreART',
    iconSrc: 'https://img.icons8.com/3d-fluency/94/hospital.png',
    hoverBorder: 'group-hover:border-orange-400/50',
    hoverColor: 'group-hover:text-orange-500',
    route: '/preart',
  },
  {
    id: 'ai',
    name: 'Ask AI',
    khmerName: 'សួរ AI',
    iconSrc: '/icons/ask-ai-clay.jpg',
    hoverBorder: 'group-hover:border-blue-400/50',
    hoverColor: 'group-hover:text-blue-500',
    route: '/ask-ai',
  },
  {
    id: 'spending',
    name: 'Spending',
    khmerName: 'ចំណាយប្រចាំខែ',
    iconSrc: '/icons/spending.svg',
    hoverBorder: 'group-hover:border-blue-400/50',
    hoverColor: 'group-hover:text-blue-500',
    route: '/spending',
  },
  {
    id: 'bank',
    name: 'Bank App',
    khmerName: 'ធនាគារ & ERP',
    iconSrc: '/icons/bank-app.svg',
    hoverBorder: 'group-hover:border-emerald-500/50',
    hoverColor: 'group-hover:text-emerald-500',
    route: '/erp',
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    khmerName: 'Antigravity Remote',
    iconSrc: '/icons/antigravity.png',
    hoverBorder: 'group-hover:border-purple-500/50',
    hoverColor: 'group-hover:text-purple-500',
    route: '/antigravity',
  },
  {
    id: 'camera',
    name: 'AI Camera',
    khmerName: 'ស្ទូឌីយោថតរូប AI',
    iconSrc: '/icons/ai-camera.png',
    hoverBorder: 'group-hover:border-sky-500/50',
    hoverColor: 'group-hover:text-sky-500',
    route: '/camera',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    khmerName: 'យូធូប',
    iconSrc: '/icons/youtube.svg',
    hoverBorder: 'group-hover:border-red-500/50',
    hoverColor: 'group-hover:text-red-500',
    route: '/youtube',
  },
  {
    id: 'dailymotion',
    name: 'Dailymotion',
    khmerName: 'ដេលីម៉ូសិន',
    iconSrc: '/icons/dailymotion.svg',
    hoverBorder: 'group-hover:border-[#0066dc]/50',
    hoverColor: 'group-hover:text-[#0066dc]',
    route: '/dailymotion',
  },
  {
    id: 'store',
    name: 'Store',
    khmerName: 'ហាងទំនិញ',
    iconSrc: '/icons/store-app-clay.jpg',
    hoverBorder: 'group-hover:border-tg-blue/50',
    hoverColor: 'group-hover:text-tg-blue',
    route: '/store',
  },
  {
    id: 'missions',
    name: 'Missions',
    khmerName: 'បេសកកម្ម',
    iconSrc: '/icons/missions-app-clay.jpg',
    hoverBorder: 'group-hover:border-tg-blue/50',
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
        (app.id === 'drive' && ('cloud'.includes(q) || 'storage'.includes(q) || 'channel'.includes(q) || 'file'.includes(q)))
    );
  }, [searchQuery, disabledApps]);

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 md:pb-6 select-none">
      {/* ── Top Header (Exact Match to AI Screen Top Bar) ── */}
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 sticky top-0 bg-tg-bg/95 backdrop-blur-xl z-20">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl overflow-hidden shrink-0 border border-tg-border/20 flex items-center justify-center bg-tg-surface p-1 shadow-sm">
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
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/40 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-all shadow-xs"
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
          <p className="text-[11px] italic text-tg-text-secondary bg-tg-bg/60 rounded-xl px-3 py-2 border border-tg-border/10">
            “{dailyQuote}”
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => router.push('/missions')}
              className="rounded-xl bg-tg-bg/70 border border-tg-border/10 p-2.5 text-left"
            >
              <p className="text-[10px] text-tg-text-secondary">Missions</p>
              <p className="text-sm font-bold text-tg-blue">
                {(() => {
                  try {
                    const raw = localStorage.getItem('tg_missions_v1');
                    return raw ? (JSON.parse(raw) as unknown[]).length : 0;
                  } catch {
                    return 0;
                  }
                })()}
              </p>
            </button>
            <button
              type="button"
              onClick={() => router.push('/habits')}
              className="rounded-xl bg-tg-bg/70 border border-tg-border/10 p-2.5 text-left"
            >
              <p className="text-[10px] text-tg-text-secondary">Habits</p>
              <p className="text-sm font-bold text-amber-500">
                {(() => {
                  try {
                    const raw = localStorage.getItem('tg_habit_saving_v1');
                    const parsed = raw ? (JSON.parse(raw) as { state?: { habits?: unknown[] } }) : null;
                    return parsed?.state?.habits?.length ?? 0;
                  } catch {
                    return 0;
                  }
                })()}
              </p>
            </button>
            <button
              type="button"
              onClick={() => router.push('/notes')}
              className="rounded-xl bg-tg-bg/70 border border-tg-border/10 p-2.5 text-left"
            >
              <p className="text-[10px] text-tg-text-secondary">Notes</p>
              <p className="text-sm font-bold text-emerald-500">
                {(() => {
                  try {
                    const raw = localStorage.getItem('tg_notes_v1');
                    return raw ? (JSON.parse(raw) as unknown[]).length : 0;
                  } catch {
                    return 0;
                  }
                })()}
              </p>
            </button>
          </div>
          <div className="space-y-1.5 pt-1">
            <div className="flex items-end gap-1.5 h-12">
              {[45, 70, 55, 85, 65, 90, 75].map((pct, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div
                    className="w-full rounded-t-md bg-tg-blue/80"
                    style={{ height: `${pct}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-between text-[9px] text-tg-text-hint px-0.5">
              <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-y-4 gap-x-2">
          {filteredApps.map((app) => (
            <button
              key={app.id}
              onClick={() => {
                if (typeof window !== 'undefined') sessionStorage.setItem('tg_nav_origin', 'tools');
                router.push(app.route);
              }}
              className="flex flex-col items-center text-center group active:scale-95 transition-transform focus:outline-none"
            >
              <div
                className={`relative w-16 h-16 rounded-[22px] p-2.5 shadow-sm border border-tg-border/30 bg-tg-surface ${app.hoverBorder} transition-all flex items-center justify-center overflow-hidden`}
              >
                <img
                  src={customIcons[app.id] || app.iconSrc}
                  alt={app.name}
                  className="w-full h-full object-contain rounded-xl drop-shadow-xs group-hover:scale-105 transition-transform"
                />
              </div>

              <span
                className={`text-xs font-semibold text-tg-text mt-1.5 ${app.hoverColor} transition-colors`}
              >
                {app.name}
              </span>
              <span className="text-[10px] text-tg-text-hint font-medium">
                {app.khmerName}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
