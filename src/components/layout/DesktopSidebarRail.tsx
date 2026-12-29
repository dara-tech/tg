'use client';

import { useLocation, useNavigate } from 'react-router-dom';
import { MessagesSquare, LayoutGrid, Calendar, CalendarClock, CircleUserRound } from 'lucide-react';
import { useUIStore } from '@/store/ui.store';

const NAV_ITEMS = [
  { path: '/dialogs', label: 'Chats', Icon: MessagesSquare },
  { path: '/tools', label: 'Tools', Icon: LayoutGrid },
  { path: '/ai', label: 'AI Apps', customIconSrc: '/icons/ai-brain.png' },
  { path: '/calendar', label: 'Calendar', Icon: Calendar },
  { path: '/meetings', label: 'Meetings', Icon: CalendarClock },
  { path: '/settings', label: 'Profile', Icon: CircleUserRound },
];

export function DesktopSidebarRail() {
  const location = useLocation();
  const navigate = useNavigate();
  const navStyle = useUIStore((s) => s.navStyle) || 'minimal';

  if (location.pathname === '/auth' || location.pathname === '/qr-scan') {
    return null;
  }

  const asideClass =
    navStyle === 'pill'
      ? 'hidden md:flex flex-col items-center w-16 shrink-0 my-3 ml-2 rounded-[28px] border border-tg-border/25 bg-tg-bg-secondary  py-3 gap-2 z-30'
      : navStyle === 'card'
      ? 'hidden md:flex flex-col items-center w-16 shrink-0 my-3 ml-2 rounded-2xl border border-tg-border/25 bg-tg-bg-secondary  py-3 gap-2 z-30'
      : navStyle === 'classic'
      ? 'hidden md:flex flex-col items-center w-16 shrink-0 border-r border-tg-border/25 bg-tg-bg-secondary py-4 gap-2 z-30'
      : 'hidden md:flex flex-col items-center w-16 shrink-0 border-r border-tg-border/15 bg-tg-bg py-4 gap-2 z-30';

  return (
    <aside className={asideClass}>
      {NAV_ITEMS.map((item) => {
        const active =
          location.pathname === item.path ||
          (item.path === '/dialogs' &&
            (location.pathname === '/' || location.pathname.startsWith('/chat/')));

        let itemClass =
          'text-tg-text-secondary hover:bg-tg-surface hover:text-tg-text rounded-2xl';
        if (active) {
          if (navStyle === 'pill') {
            itemClass = 'bg-tg-blue text-white  rounded-full';
          } else if (navStyle === 'card') {
            itemClass = 'bg-tg-blue text-white  rounded-xl';
          } else if (navStyle === 'classic') {
            itemClass = 'text-tg-blue bg-tg-blue/10 rounded-xl';
          } else {
            itemClass = 'text-tg-text bg-tg-surface rounded-2xl';
          }
        }

        return (
          <button
            key={item.path}
            type="button"
            onClick={() => navigate(item.path)}
            title={item.label}
            aria-label={item.label}
            className={`w-11 h-11 flex flex-col items-center justify-center gap-0.5 transition-all relative ${itemClass}`}
          >
            {item.customIconSrc ? (
              <img
                src={item.customIconSrc}
                alt={item.label}
                className="w-5 h-5 rounded-md object-cover"
              />
            ) : (
              item.Icon && <item.Icon className="w-5 h-5" />
            )}
            {(navStyle === 'classic' || navStyle === 'card') && (
              <span className="text-[9px] font-medium leading-none">{item.label}</span>
            )}
          </button>
        );
      })}
    </aside>
  );
}
