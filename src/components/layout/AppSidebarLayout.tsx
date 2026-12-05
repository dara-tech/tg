'use client';

import type { ReactNode } from 'react';

interface AppSidebarLayoutProps {
  sidebar: ReactNode;
  children: ReactNode;
}

export function AppSidebarLayout({ sidebar, children }: AppSidebarLayoutProps) {
  return (
    <div className="flex-1 min-h-0 flex w-full overflow-hidden">
      <aside className="hidden md:flex md:w-72 lg:w-80 shrink-0 border-r border-tg-border/15 bg-tg-bg-secondary/40 flex-col min-h-0 overflow-y-auto scrollbar-hide">
        {sidebar}
      </aside>
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
}
