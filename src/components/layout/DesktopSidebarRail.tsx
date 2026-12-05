'use client';

import { useLocation, useNavigate } from 'react-router-dom';
import { MessagesSquare, LayoutGrid, Calendar, CircleUserRound } from 'lucide-react';

const NAV_ITEMS = [
  { path: '/dialogs', label: 'Chats', Icon: MessagesSquare },
  { path: '/tools', label: 'Tools', Icon: LayoutGrid },
  { path: '/ai', label: 'AI Apps', customIconSrc: '/icons/ai-brain.png' },
  { path: '/calendar', label: 'Calendar', Icon: Calendar },
  { path: '/settings', label: 'Profile', Icon: CircleUserRound },
];

export function DesktopSidebarRail() {
  const location = useLocation();
  const navigate = useNavigate();

  if (location.pathname === '/auth' || location.pathname === '/qr-scan') {
    return null;
  }

  return (
    <aside className="hidden md:flex flex-col items-center w-16 shrink-0 border-r border-tg-border/15 bg-tg-bg-secondary/60 py-4 gap-2 z-30">
      {NAV_ITEMS.map((item) => {
        const active =
          location.pathname === item.path ||
          (item.path === '/dialogs' &&
            (location.pathname === '/' || location.pathname.startsWith('/chat/')));
        return (
          <button
            key={item.path}
            type="button"
            onClick={() => navigate(item.path)}
            title={item.label}
            aria-label={item.label}
            className={`w-11 h-11 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
              active
                ? 'bg-tg-blue/15 text-tg-blue'
                : 'text-tg-text-secondary hover:bg-tg-surface hover:text-tg-text'
            }`}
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
            <span className="text-[9px] font-medium leading-none">{item.label}</span>
          </button>
        );
      })}
    </aside>
  );
}
