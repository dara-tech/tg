'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import clsx from 'clsx';
import { CircleUserRound, MessagesSquare, Calendar, LayoutGrid, Bot } from 'lucide-react';
import { useDialogsStore } from '@/store/dialogs.store';
import { useAuthStore } from '@/store/auth.store';
import { NAV_STYLES, useUIStore } from '@/store/ui.store';

const TABS = [
  { href: '/dialogs',  label: 'Chats',    Icon: MessagesSquare  },
  { href: '/tools',    label: 'Tools',    Icon: LayoutGrid      },
  { href: '/ai',       label: 'AI Apps',  Icon: Bot, customIconSrc: '/icons/ai-brain.png' },
  { href: '/calendar', label: 'Calendar', Icon: Calendar        },
  { href: '/settings', label: 'Profile',  Icon: CircleUserRound },
];

function renderTabIcon(
  tab: (typeof TABS)[number],
  active: boolean,
  activeClass = 'text-tg-blue',
  badgeCount = 0
) {
  if (tab.customIconSrc) {
    return (
      <div className="relative inline-flex items-center justify-center">
        <img
          src={tab.customIconSrc}
          alt={tab.label}
          className={clsx(
            'w-7 h-7 object-contain transition-transform',
            active
              ? 'scale-110  brightness-105'
              : 'opacity-80 hover:opacity-100 hover:scale-105'
          )}
        />
        {badgeCount > 0 && (
          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-none tabular-nums inline-flex items-center justify-center">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </div>
    );
  }

  const Icon = tab.Icon;
  return (
    <div className="relative inline-flex items-center justify-center">
      <Icon
        className={clsx('w-6 h-6 transition-transform', active ? `${activeClass} scale-105` : 'text-tg-text-hint')}
        strokeWidth={active ? 2.2 : 1.75}
      />
      {badgeCount > 0 && (
        <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#ff3b30] text-white text-[9px] font-bold leading-none tabular-nums inline-flex items-center justify-center ">
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}
    </div>
  );
}

/**
 * iOS-native-style bottom tab bar.
 * - Uses Next.js <Link prefetch> + eager route prefetching for instant tab switches
 * - shrink-0 stays in the flex column
 * - paddingBottom handles iOS Home Indicator safe area
 */
export function BottomNav() {
  const pathname = usePathname();
  const router   = useRouter();
  const theme        = useUIStore((s) => s.theme);
  const rawNavStyle = useUIStore((s) => s.navStyle);
  // Liquid Glass theme always uses the floating frosted dock
  const navStyle    = theme === 'liquid' ? 'dock' : NAV_STYLES[rawNavStyle] ? rawNavStyle : 'minimal';
  const isAuthorized = useAuthStore((s) => s.isAuthorized);
  const totalUnread = useDialogsStore((s) =>
    s.dialogs.reduce((acc, d) => acc + (!d.isMuted && d.unreadCount > 0 ? d.unreadCount : 0), 0)
  );

  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const checkInputFocus = () => {
      const el = document.activeElement as HTMLElement | null;
      const isInput =
        Boolean(el) &&
        (el!.tagName === 'INPUT' || el!.tagName === 'TEXTAREA' || el!.isContentEditable);
      const vvShrink =
        typeof window !== 'undefined' &&
        window.visualViewport &&
        window.visualViewport.height < window.innerHeight * 0.78;
      setKeyboardOpen(Boolean(isInput || vvShrink));
    };

    document.addEventListener('focusin', checkInputFocus);
    document.addEventListener('focusout', () => setTimeout(checkInputFocus, 50));
    window.visualViewport?.addEventListener('resize', checkInputFocus);
    return () => {
      document.removeEventListener('focusin', checkInputFocus);
      window.visualViewport?.removeEventListener('resize', checkInputFocus);
    };
  }, []);

  const hide =
    keyboardOpen ||
    pathname.startsWith('/chat/') ||
    pathname.startsWith('/profile/') ||
    pathname === '/auth' ||
    (pathname === '/' && !isAuthorized) ||
    pathname.startsWith('/camera') ||
    pathname.startsWith('/photography') ||
    pathname.startsWith('/ask-ai') ||
    pathname.startsWith('/nchads-contacts') ||
    pathname.startsWith('/preart') ||
    pathname.startsWith('/notes');

  useEffect(() => {
    const onShow = () => setKeyboardOpen(true);
    const onHide = () => setKeyboardOpen(false);
    window.addEventListener('appKeyboardShow', onShow);
    window.addEventListener('appKeyboardHide', onHide);
    return () => {
      window.removeEventListener('appKeyboardShow', onShow);
      window.removeEventListener('appKeyboardHide', onHide);
    };
  }, []);

  const isTabActive = (href: string) => {
    if (href === '/dialogs') return pathname === '/' || pathname.startsWith('/dialogs');
    if (href === '/tools')
      return (
        pathname.startsWith('/tools') ||
        pathname.startsWith('/music') ||
        pathname.startsWith('/drive') ||
        pathname.startsWith('/youtube') ||
        pathname.startsWith('/dailymotion') ||
        pathname.startsWith('/erp') ||
        pathname.startsWith('/bank') ||
        pathname.startsWith('/qr-scan') ||
        pathname.startsWith('/search')
      );
    if (href === '/ai')
      return (
        pathname.startsWith('/ai') ||
        pathname.startsWith('/transcribe')
      );
    if (href === '/calendar')
      return pathname.startsWith('/calendar');
    if (href === '/settings')
      return pathname.startsWith('/settings') || pathname.startsWith('/profile');
    return pathname.startsWith(href);
  };

  useEffect(() => {
    if (hide) return;
    TABS.forEach((t) => router.prefetch(t.href));
    router.prefetch('/search');
    router.prefetch('/erp');
  }, [hide, router]);

  if (hide || keyboardOpen) return null;

  const safeStyle: React.CSSProperties = {
    paddingBottom: 'max(0px, calc(env(safe-area-inset-bottom, 0px) - 14px))',
  };

  const safeWrapperStyle: React.CSSProperties = {
    paddingBottom: 'max(0px, calc(env(safe-area-inset-bottom, 0px) - 14px))',
  };

  /* ── PILL (default) ── */
  if (navStyle === 'pill') {
    return (
      <div className="shrink-0 w-full px-4 pt-0 -mb-1 pointer-events-none z-30" style={safeWrapperStyle}>
        <nav className="max-w-md mx-auto w-full pointer-events-auto bg-tg-bg-secondary border border-tg-border/25  rounded-t-none rounded-b-[38px] overflow-hidden">
          <div className="flex items-stretch justify-around px-3 pt-2 pb-2">
            {TABS.map((tab) => {
              const active = isTabActive(tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch
                  className={clsx(
                    'flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 transition-all mx-0.5 border-0 ',
                    active ? 'bg-tg-blue text-white rounded-2xl' : 'active:bg-tg-surface bg-transparent'
                  )}
                >
                  {renderTabIcon(tab, active, 'text-white', tab.href === '/dialogs' ? totalUnread : 0)}
                  <span className={clsx('text-[10px] font-semibold', active ? 'text-white' : 'text-tg-text-hint')}>
                    {tab.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  /* ── CLASSIC ── */
  if (navStyle === 'classic') {
    return (
      <nav
        className="shrink-0 w-full bg-tg-bg-secondary/85 backdrop-blur-2xl border-t border-tg-border/15 [data-theme='manga']_&:border-t-0 [data-theme='zen']_&:border-t-0 pt-1 "
        style={safeStyle}
      >
        <div className="flex items-stretch justify-around px-2 pb-1">
          {TABS.map(tab => {
            const active = isTabActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch
                className="flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition-colors active:bg-tg-surface border-0 "
              >
                {renderTabIcon(tab, active, 'text-tg-blue', tab.href === '/dialogs' ? totalUnread : 0)}
                <span className={clsx('text-[10px] font-semibold', active ? 'text-tg-blue' : 'text-tg-text-hint')}>
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  /* ── CARD ── */
  if (navStyle === 'card') {
    return (
      <div className="shrink-0 w-full px-4 pt-0 -mb-1 pointer-events-none z-30" style={safeWrapperStyle}>
        <nav className="max-w-md mx-auto w-full pointer-events-auto bg-tg-bg-secondary border border-tg-border/25  rounded-t-none rounded-b-[38px] overflow-hidden">
          <div className="flex items-stretch justify-around gap-1 px-3 pt-2 pb-2">
            {TABS.map((tab) => {
              const active = isTabActive(tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  prefetch
                  className={clsx(
                    'flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 transition-all border-0 ',
                    active ? 'bg-tg-blue text-white rounded-2xl' : 'active:bg-tg-surface bg-transparent'
                  )}
                >
                  {renderTabIcon(tab, active, 'text-white', tab.href === '/dialogs' ? totalUnread : 0)}
                  <span className={clsx('text-[10px] font-semibold', active ? 'text-white' : 'text-tg-text-hint')}>
                    {tab.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  /* ── GLASS DOCK (v3 floating capsule) ── */
  if (navStyle === 'dock') {
    return (
      <div
        className="shrink-0 w-full px-3.5 pt-0 z-30 pointer-events-none"
        style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
      >
        <nav className="max-w-md mx-auto w-full pointer-events-auto h-[66px] rounded-[33px] bg-tg-bg-secondary/90 backdrop-blur-2xl border border-tg-border/30 flex items-center justify-around px-2.5">
          {TABS.map((tab) => {
            const active = isTabActive(tab.href);
            const badgeCount = tab.href === '/dialogs' ? totalUnread : 0;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch
                aria-label={tab.label}
                className="relative w-[52px] h-[52px] rounded-full flex items-center justify-center transition-transform active:scale-90"
              >
                {tab.href === '/dialogs' ? (
                  <span className="relative inline-flex items-center justify-center">
                    <svg
                      width="31"
                      height="31"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      className={active ? 'text-tg-blue' : 'text-tg-text-hint'}
                    >
                      <path d="M12 3C6.9 3 3 6.6 3 11.1c0 2.3 1 4.3 2.7 5.7-.1 1-.5 2.4-1.5 3.4 1.9-.1 3.6-.8 4.7-1.5 1 .3 2 .4 3.1.4 5.1 0 9-3.6 9-8.1S17.1 3 12 3Z" />
                    </svg>
                    {badgeCount > 0 && (
                      <span className="absolute -top-1 -left-2.5 min-w-[24px] h-[19px] px-[5px] rounded-[10px] bg-[#ff3b30] text-white text-[11px] font-bold leading-none tabular-nums inline-flex items-center justify-center border-2 border-tg-bg-secondary">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </span>
                ) : tab.customIconSrc ? (
                  <img
                    src={tab.customIconSrc}
                    alt={tab.label}
                    className={clsx(
                      'w-10 h-10 object-contain rounded-[10px] transition-transform',
                      active ? 'scale-105' : 'opacity-85'
                    )}
                  />
                ) : (
                  (() => {
                    const Icon = tab.Icon;
                    return (
                      <Icon
                        className={clsx('w-[26px] h-[26px]', active ? 'text-tg-blue' : 'text-tg-text-hint')}
                        strokeWidth={active ? 2.1 : 1.8}
                      />
                    );
                  })()
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    );
  }

  /* ── MINIMAL ── */
  return (
    <div className="shrink-0 w-full px-4 pt-0 -mb-1 pointer-events-none z-30" style={safeWrapperStyle}>
      <nav className="max-w-md mx-auto w-full pointer-events-auto bg-tg-bg-secondary border border-tg-border/25  rounded-t-none rounded-b-[38px] overflow-hidden">
        <div className="flex items-stretch justify-around px-3 pt-2 pb-2.5">
          {TABS.map((tab) => {
            const active = isTabActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch
                aria-label={tab.label}
                className="flex-1 flex flex-col items-center justify-center gap-1.5 py-1 px-1 transition-all active:scale-95 border-0  bg-transparent"
              >
                {renderTabIcon(tab, active, 'text-tg-text', tab.href === '/dialogs' ? totalUnread : 0)}
                <span
                  className={clsx(
                    'w-1.5 h-1.5 rounded-full transition-all duration-200',
                    active ? 'bg-[#ff3b30] scale-100 opacity-100' : 'bg-transparent scale-0 opacity-0'
                  )}
                />
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
