'use client';

import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  MessagesSquare,
  LayoutGrid,
  Calendar,
  CalendarClock,
  CircleUserRound,
  Send,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { useDialogsStore } from '@/store/dialogs.store';
import { useAppManagerStore } from '@/store/appManager.store';

const NAV_ITEMS = [
  { id: 'chats', path: '/dialogs', label: 'Chats', Icon: MessagesSquare, kbd: '⌘1' },
  { id: 'tools', path: '/tools', label: 'Tools', Icon: LayoutGrid, kbd: '⌘2' },
  { id: 'calendar', path: '/calendar', label: 'Calendar', Icon: Calendar, kbd: '⌘3' },
  { id: 'meetings', path: '/meetings', label: 'Meetings', Icon: CalendarClock, kbd: '⌘4' },
  { id: 'profile', path: '/settings', label: 'Profile', Icon: CircleUserRound, kbd: '⌘5' },
] as const;

const PINNED_TOOLS = [
  { id: 'timesheet', label: 'Timesheet', icon: '/icons/timesheet.svg', route: '/timesheet' },
  { id: 'notes', label: 'Notes', icon: '/icons/notes.jpg', route: '/notes' },
  { id: 'music', label: 'Music', icon: '/icons/music.svg', route: '/music' },
  { id: 'planner', label: 'Planner', icon: '/icons/planner.svg', route: '/planner' },
  { id: 'ai', label: 'Ask AI', icon: '/icons/ask-ai-clay.jpg', route: '/ask-ai' },
  { id: 'bank', label: 'Bank App', icon: '/icons/bank-app.svg', route: '/erp' },
];

const HIDDEN_PREFIXES = ['/auth', '/qr-scan', '/camera', '/photography'];

function activeTabOf(pathname: string): string {
  if (pathname === '/' || pathname === '/dialogs' || pathname.startsWith('/chat/')) return 'chats';
  if (pathname.startsWith('/calendar')) return 'calendar';
  if (pathname.startsWith('/meetings')) return 'meetings';
  if (pathname.startsWith('/settings') || pathname.startsWith('/profile/')) return 'profile';
  return 'tools';
}

export function DesktopSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const customIcons = useAppManagerStore((s) => s.customIcons);
  const totalUnread = useDialogsStore((s) =>
    s.dialogs.reduce((acc, d) => acc + (!d.isMuted && d.unreadCount > 0 ? d.unreadCount : 0), 0)
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      const idx = Number(e.key) - 1;
      if (!Number.isInteger(idx) || idx < 0 || idx >= NAV_ITEMS.length) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      e.preventDefault();
      navigate(NAV_ITEMS[idx].path);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  if (HIDDEN_PREFIXES.some((p) => location.pathname.startsWith(p))) return null;

  const activeTab = activeTabOf(location.pathname);

  return (
    <aside className="hidden xl:flex flex-col w-[250px] shrink-0 min-h-0 overflow-y-auto scrollbar-hide border-r border-tg-border/25 bg-tg-bg-secondary px-3 pb-3 pt-4 z-30 select-none">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-2 pb-0.5 pt-1 shrink-0">
        <span
          className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl text-[#04110C]"
          style={{
            background: 'linear-gradient(145deg,#2BD3A0,#0E9168 60%,#0A6B4D)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,.25), 0 6px 18px rgba(14,145,104,.25)',
          }}
        >
          <Send className="h-[18px] w-[18px]" strokeWidth={2.2} />
        </span>
        <div className="min-w-0">
          <div className="text-[15px] font-extrabold leading-[1.1] tracking-[-0.01em] text-tg-text truncate">
            Telegram Workspace
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-tg-text-hint truncate">Personal tools &amp; chats</div>
        </div>
      </div>

      {/* Primary navigation */}
      <nav className="mt-[18px] flex flex-col gap-0.5">
        {NAV_ITEMS.map((item) => {
          const on = activeTab === item.id;
          const badge = item.id === 'chats' ? totalUnread : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.path)}
              aria-current={on ? 'page' : undefined}
              title={`${item.label} (${item.kbd.replace('⌘', 'Ctrl/⌘+')})`}
              className={`flex h-10 items-center gap-[11px] rounded-[11px] px-2.5 text-left text-[13.5px] font-semibold transition-colors ${
                on ? 'bg-tg-blue/15 text-tg-text' : 'text-tg-text-secondary hover:bg-tg-surface hover:text-tg-text'
              }`}
            >
              <item.Icon className={`h-[18px] w-[18px] shrink-0 ${on ? 'text-tg-blue' : ''}`} strokeWidth={2} />
              <span>{item.label}</span>
              {badge > 0 && !on ? (
                <span className="ml-auto inline-grid h-[18px] min-w-[20px] place-items-center rounded-full bg-tg-blue px-1.5 text-[10.5px] font-bold tabular-nums text-white">
                  {badge > 99 ? '99+' : badge}
                </span>
              ) : (
                <span className={`ml-auto text-[10px] font-semibold tracking-[0.04em] ${on ? 'text-tg-blue/85' : 'text-tg-text-hint'}`}>
                  {item.kbd}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Pinned tools */}
      <div className="mt-[18px] flex flex-col gap-0.5">
        <div className="flex items-center justify-between px-2.5 pb-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-tg-text-hint">
          <span>Pinned tools</span>
          <button
            type="button"
            onClick={() => navigate('/tools')}
            aria-label="Browse tools"
            title="Browse tools"
            className="grid h-5 w-5 place-items-center rounded-md text-tg-text-hint transition-colors hover:bg-tg-surface hover:text-tg-text"
          >
            <Plus className="h-[13px] w-[13px]" strokeWidth={2.2} />
          </button>
        </div>
        {PINNED_TOOLS.map((tool) => {
          const on = location.pathname === tool.route;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => navigate(tool.route)}
              className={`flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] font-medium transition-colors ${
                on ? 'bg-tg-surface text-tg-text' : 'text-tg-text-secondary hover:bg-tg-surface hover:text-tg-text'
              }`}
            >
              <img
                src={customIcons[tool.id] || tool.icon}
                alt=""
                className="h-[22px] w-[22px] shrink-0 rounded-[7px] bg-tg-surface object-cover p-0.5"
              />
              <span className="truncate">{tool.label}</span>
            </button>
          );
        })}
      </div>

      {/* Account */}
      <div className="mt-auto shrink-0 pt-3">
        <div className="flex items-center gap-2.5 rounded-[14px] border border-tg-border/30 bg-tg-surface px-2.5 py-2">
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold tracking-[0.02em] text-white"
            style={{ background: 'linear-gradient(145deg,#10A37F,#0E9168 55%,#083F2E)' }}
          >
            CS
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-bold leading-tight text-tg-text">Choel Sovandara</div>
            <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-tg-text-secondary">
              <i className="block h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
              Online
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Settings"
            title="Settings"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-tg-text-hint transition-colors hover:bg-tg-bg-secondary hover:text-tg-text"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
