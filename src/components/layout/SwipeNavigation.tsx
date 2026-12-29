'use client';
import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

const MAIN_TABS = ['/dialogs', '/tools', '/ai', '/calendar', '/meetings', '/settings'] as const;

export function SwipeNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const touchStartRef = useRef<{ x: number; y: number; time: number; isEdge: boolean; isInteractive: boolean } | null>(null);

  useEffect(() => {
    const isSubScreen =
      pathname.startsWith('/chat/') ||
      pathname.startsWith('/profile/') ||
      pathname === '/qr-scan' ||
      pathname === '/search' ||
      pathname === '/erp' ||
      pathname === '/camera' ||
      pathname === '/photography' ||
      pathname === '/youtube' ||
      pathname === '/dailymotion' ||
      pathname === '/transcribe';

    const currentTabIndex = MAIN_TABS.findIndex(
      (tab) => pathname === tab || (tab === '/dialogs' && pathname === '/')
    );

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const target = e.target as HTMLElement | null;

      // Ignore touches inside form inputs, sliders, media controls or horizontally scrolling carousels
      const isInteractive = Boolean(
        target?.closest('input, textarea, select, button, [data-no-swipe], .overflow-x-auto, input[type="range"]')
      );

      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now(),
        isEdge: touch.clientX <= 45,
        isInteractive,
      };
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStartRef.current || e.changedTouches.length !== 1) return;
      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaY = Math.abs(touch.clientY - touchStartRef.current.y);
      const deltaTime = Date.now() - touchStartRef.current.time;
      const { isEdge, isInteractive } = touchStartRef.current;
      touchStartRef.current = null;

      // 1. Edge-swipe to go back (sub-screens like /chat/:id, /profile/:id)
      if (isSubScreen && isEdge) {
        if (deltaX >= 60 && deltaY < deltaX * 0.7 && deltaTime < 500) {
          try {
            Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
          } catch {}
          if (window.history.length > 1) {
            router.back();
          } else {
            router.push('/dialogs');
          }
          return;
        }
      }

      // 2. Swipe navigation between main tabs (Chats <-> Tools <-> AI <-> Calendar <-> Profile)
      if (currentTabIndex !== -1 && !isInteractive && !isSubScreen) {
        // Must be a distinct horizontal swipe
        if (Math.abs(deltaX) >= 80 && deltaY < Math.abs(deltaX) * 0.5 && deltaTime < 400) {
          if (deltaX < 0 && currentTabIndex < MAIN_TABS.length - 1) {
            // Swiped left -> next tab
            try {
              Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
            } catch {}
            router.push(MAIN_TABS[currentTabIndex + 1]);
          } else if (deltaX > 0 && currentTabIndex > 0) {
            // Swiped right -> previous tab
            try {
              Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
            } catch {}
            router.push(MAIN_TABS[currentTabIndex - 1]);
          }
        }
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [pathname, router]);

  return null;
}
