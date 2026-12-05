'use client';

import { useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, LayoutGrid, Sparkles, Settings, Calendar } from 'lucide-react';

const NAV_ITEMS = [
  { path: '/dialogs', label: 'Chats', icon: MessageCircle },
  { path: '/tools', label: 'Apps', icon: LayoutGrid },
  { path: '/ask-ai', label: 'Ask AI', icon: Sparkles },
  { path: '/calendar', label: 'Calendar', icon: Calendar },
  { path: '/settings', label: 'Settings', icon: Settings },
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
        const Icon = item.icon;
        const active =
          location.pathname === item.path ||
          (item.path === '/dialogs' && location.pathname.startsWith('/chat/'));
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
            <Icon className="w-5 h-5" />
            <span className="text-[9px] font-medium leading-none">{item.label}</span>
          </button>
        );
      })}
    </aside>
  );
}
