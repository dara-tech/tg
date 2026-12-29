'use client';
import { useState, useEffect, Suspense } from 'react';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth.store';
import { DesktopChatSplit } from './DesktopChatSplit';
import { ToolsScreen, CalendarScreen, MeetingsScreen, SettingsScreen, AiScreen } from '@/app/lazyRoutes';

function TabFallback() {
  return (
    <div className="flex-1 min-h-0 flex items-center justify-center bg-tg-bg">
      <div className="w-7 h-7 rounded-full border-2 border-tg-primary/20 border-t-tg-primary animate-spin" />
    </div>
  );
}

const TAB_PATHS = ['/dialogs', '/tools', '/contacts', '/ai', '/calendar', '/meetings', '/settings'] as const;
type TabPath = (typeof TAB_PATHS)[number];

function matchTab(pathname: string, isAuthorized: boolean): TabPath | null {
  if (pathname === '/' && isAuthorized) return '/dialogs';
  for (const p of TAB_PATHS) {
    if (pathname === p || pathname.startsWith(`${p}/`)) return p;
  }
  return null;
}

export function KeepAliveTabs({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthorized = useAuthStore((s) => s.isAuthorized);
  const activeTab = matchTab(pathname, isAuthorized);
  const [mounted, setMounted] = useState<Record<TabPath, boolean>>({
    '/dialogs': isAuthorized,
    '/tools': activeTab === '/tools',
    '/contacts': activeTab === '/contacts',
    '/ai': activeTab === '/ai',
    '/calendar': activeTab === '/calendar',
    '/meetings': activeTab === '/meetings',
    '/settings': activeTab === '/settings',
  });

  useEffect(() => {
    if (activeTab) {
      setMounted((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
    }
  }, [activeTab]);

  return (
    <>
      {isAuthorized && mounted['/dialogs'] && (
        <div className={activeTab === '/dialogs' ? 'flex-1 min-h-0 flex flex-col h-full' : 'hidden'}>
          <DesktopChatSplit mode="list" />
        </div>
      )}
      {mounted['/tools'] && (
        <div className={activeTab === '/tools' ? 'flex-1 min-h-0 flex flex-col h-full' : 'hidden'}>
          <Suspense fallback={<TabFallback />}>
            <ToolsScreen />
          </Suspense>
        </div>
      )}
      {mounted['/contacts'] && (
        <div className={activeTab === '/contacts' ? 'flex-1 min-h-0 flex flex-col h-full' : 'hidden'}>
          <Suspense fallback={<TabFallback />}>
            <ToolsScreen />
          </Suspense>
        </div>
      )}
      {mounted['/ai'] && (
        <div className={activeTab === '/ai' ? 'flex-1 min-h-0 flex flex-col h-full' : 'hidden'}>
          <Suspense fallback={<TabFallback />}>
            <AiScreen />
          </Suspense>
        </div>
      )}
      {mounted['/calendar'] && (
        <div className={activeTab === '/calendar' ? 'flex-1 min-h-0 flex flex-col h-full' : 'hidden'}>
          <Suspense fallback={<TabFallback />}>
            <CalendarScreen />
          </Suspense>
        </div>
      )}
      {mounted['/meetings'] && (
        <div className={activeTab === '/meetings' ? 'flex-1 min-h-0 flex flex-col h-full' : 'hidden'}>
          <Suspense fallback={<TabFallback />}>
            <MeetingsScreen />
          </Suspense>
        </div>
      )}
      {mounted['/settings'] && (
        <div className={activeTab === '/settings' ? 'flex-1 min-h-0 flex flex-col h-full' : 'hidden'}>
          <Suspense fallback={<TabFallback />}>
            <SettingsScreen />
          </Suspense>
        </div>
      )}
      {!activeTab && (
        <div className="flex-1 min-h-0 flex flex-col h-full w-full">
          {children}
        </div>
      )}
    </>
  );
}
