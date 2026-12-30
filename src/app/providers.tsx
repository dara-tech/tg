'use client';
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';
import { MTProtoProvider } from '@/providers/MTProtoProvider';
import { ToastContainer }  from '@/components/ui/Toast';
import { ActiveCallOverlay } from '@/components/call/ActiveCallOverlay';
import { ACCENT_COLORS, BG_THEMES, BUBBLE_COLOR_PRESETS, KHMER_FONTS, useUIStore } from '@/store/ui.store';
import { generateRandomPalette, randomThemeCss } from './randomTheme';
import { runAutoBackupIfDue } from '@/services/backup.service';

const RANDOM_THEME_STYLE_ID = 'tg-random-theme';

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const theme = useUIStore((s) => s.theme);
  const randomSeed = useUIStore((s) => s.randomSeed);
  const accent = useUIStore((s) => s.accent);
  const bubbleColor = useUIStore((s) => s.bubbleColor);
  const khmerFont = useUIStore((s) => s.khmerFont);

  useEffect(() => {
    const root = document.documentElement;
    const safeTheme = BG_THEMES[theme] ? theme : 'black';
    root.dataset.theme = safeTheme;
    root.style.removeProperty('background-color');
    document.body.style.removeProperty('background-color');

    const isDark = Boolean(BG_THEMES[safeTheme]?.isDark);
    const randomPalette = safeTheme === 'random' ? generateRandomPalette(randomSeed) : null;
    let randomStyle = document.getElementById(RANDOM_THEME_STYLE_ID) as HTMLStyleElement | null;
    if (randomPalette) {
      if (!randomStyle) {
        randomStyle = document.createElement('style');
        randomStyle.id = RANDOM_THEME_STYLE_ID;
        document.head.appendChild(randomStyle);
      }
      randomStyle.textContent = randomThemeCss(randomPalette);
    } else if (randomStyle) {
      randomStyle.textContent = '';
    }
    const themeBg =
      safeTheme === 'zen' ? '#FAF9F6' :
      safeTheme === 'white' ? '#FFFFFF' :
      safeTheme === 'cream' ? '#FAF7F2' :
      safeTheme === 'clay' ? '#F1F5F9' :
      safeTheme === 'manga' ? '#FFFFFF' :
      safeTheme === 'bento' ? '#09090B' :
      safeTheme === 'emerald' ? '#07120E' :
      safeTheme === 'dark' ? '#0F172A' :
      randomPalette ? randomPalette.bg :
      '#000000';

    // 1. Capacitor Native Status Bar: Light style = Dark text/icons (for light backgrounds); Dark style = Light text/icons
    if (Capacitor.isPluginAvailable('StatusBar')) {
      StatusBar.setStyle({
        style: isDark ? Style.Dark : Style.Light,
      }).catch(() => {});
      StatusBar.show().catch(() => {});
    }

    // 2. Web / PWA / Safari meta tags and color-scheme
    root.style.colorScheme = isDark ? 'dark' : 'light';

    let themeMeta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(themeMeta);
    }
    themeMeta.setAttribute('content', themeBg);

    let appleStatusBarMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (appleStatusBarMeta) {
      appleStatusBarMeta.setAttribute('content', isDark ? 'black-translucent' : 'default');
    }

    if (safeTheme === 'manga' || safeTheme === 'zen') {
      // Manga & Zen UI require strict monochrome ink consistency across all elements
      root.style.setProperty('--tg-blue', '#18181B');
      root.style.setProperty('--tg-blue-rgb', '24 24 27');
      root.style.setProperty('--tg-blue-dark', '#09090B');
      root.style.setProperty('--tg-blue-dark-rgb', '9 9 11');
      root.style.setProperty('--tg-bubble', '#18181B');
      root.style.setProperty('--tg-bubble-rgb', '24 24 27');
    } else if (safeTheme === 'emerald') {
      // Emerald Night: single emerald accent regardless of selected accent color
      root.style.setProperty('--tg-blue', '#0E9168');
      root.style.setProperty('--tg-blue-rgb', '14 145 104');
      root.style.setProperty('--tg-blue-dark', '#0A7A56');
      root.style.setProperty('--tg-blue-dark-rgb', '10 122 86');
      root.style.setProperty('--tg-bubble', '#0E9168');
      root.style.setProperty('--tg-bubble-rgb', '14 145 104');
    } else if (safeTheme === 'random') {
      // Random Palette: the injected palette stylesheet owns every token,
      // including the accent — clear inline overrides from previous themes.
      root.style.removeProperty('--tg-blue');
      root.style.removeProperty('--tg-blue-rgb');
      root.style.removeProperty('--tg-blue-dark');
      root.style.removeProperty('--tg-blue-dark-rgb');
      root.style.removeProperty('--tg-bubble');
      root.style.removeProperty('--tg-bubble-rgb');
    } else {
      const colors = ACCENT_COLORS[accent] ?? ACCENT_COLORS.purple;
      root.style.setProperty('--tg-blue', colors.primary);
      root.style.setProperty('--tg-blue-rgb', hexToRgb(colors.primary));
      root.style.setProperty('--tg-blue-dark', colors.dark);
      root.style.setProperty('--tg-blue-dark-rgb', hexToRgb(colors.dark));

      root.style.setProperty('--tg-bubble', colors.primary);
      root.style.setProperty('--tg-bubble-rgb', hexToRgb(colors.primary));
    }
  }, [theme, accent, randomSeed]);

  useEffect(() => {
    let cancelled = false;
    const root = document.documentElement;
    const fontMeta = KHMER_FONTS[khmerFont] ?? KHMER_FONTS.hanuman;
    const familyStack = `"ActiveKhmerFont", "Google Sans", "Google Sans Text", -apple-system, "Segoe UI", Roboto, sans-serif`;
    root.style.setProperty('--tg-khmer-font', '"ActiveKhmerFont"');
    document.body.style.fontFamily = familyStack;

    const styleId = 'tg-khmer-font-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    if (khmerFont === 'hanuman') {
      // Default Khmer face is declared statically in globals.css — no runtime fetch needed.
      styleEl.textContent = '';
      return;
    }

    if (khmerFont === 'krasar') {
      styleEl.textContent = `
        @font-face {
          font-family: 'ActiveKhmerFont';
          font-style: normal;
          font-weight: 400;
          font-display: swap;
          src: url('/fonts/Krasar-Regular.ttf') format('truetype');
          unicode-range: U+1780-17FF, U+19E0-19FF, U+200C-200D, U+25CC;
          ascent-override: 125%;
          descent-override: 50%;
          line-gap-override: 15%;
        }
        @font-face {
          font-family: 'ActiveKhmerFont';
          font-style: normal;
          font-weight: 700;
          font-display: swap;
          src: url('/fonts/Krasar-Bold.ttf') format('truetype');
          unicode-range: U+1780-17FF, U+19E0-19FF, U+200C-200D, U+25CC;
          ascent-override: 125%;
          descent-override: 50%;
          line-gap-override: 15%;
        }
      `;
      return
    }

    const url = `https://fonts.googleapis.com/css2?family=${fontMeta.query}&display=swap`;
    fetch(url)
      .then((res) => res.text())
      .then((css) => {
        if (cancelled) return;
        // Rewrite Google Fonts @font-face to ActiveKhmerFont strictly scoped to Khmer Unicode blocks
        // Filter out non-Khmer subset blocks so they don't overwrite the Khmer font file
        const scopedCss = css.replace(/@font-face\s*\{([^}]*)\}/g, (_match, body: string) => {
          const urMatch = body.match(/unicode-range:\s*([^;]+);/);
          if (urMatch && !urMatch[1].includes('1780') && !urMatch[1].includes('17FF')) {
            return '';
          }
          const cleaned = body
            .replace(/font-family:\s*['"][^'"]+['"]\s*;/g, "font-family: 'ActiveKhmerFont';")
            .replace(/unicode-range:\s*[^;]+;/g, '');
          return `@font-face {${cleaned}\n  unicode-range: U+1780-17FF, U+19E0-19FF, U+200C-200D, U+25CC;\n  ascent-override: 125%;\n  descent-override: 50%;\n  line-gap-override: 15%;\n}`;
        });
        if (styleEl) {
          styleEl.textContent = scopedCss;
        }
      })
      .catch((err) => {
        console.error('Failed to load Khmer font:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [khmerFont]);

  useEffect(() => {
    const root = document.documentElement;
    let cleanup: (() => void) | undefined;

    if (Capacitor.isNativePlatform()) {
      let isSubscribed = true;
      let showHandler: any = null;
      let hideHandler: any = null;

      Keyboard.addListener('keyboardWillShow', (info) => {
        if (!isSubscribed) return;
        root.dataset.keyboard = 'open';
        root.style.setProperty('--keyboard-height', `${info.keyboardHeight}px`);
        root.style.setProperty('--app-height', `${window.innerHeight - info.keyboardHeight}px`);
        window.dispatchEvent(new CustomEvent('appKeyboardShow', { detail: info }));
      }).then((h) => {
        showHandler = h;
      });

      Keyboard.addListener('keyboardWillHide', () => {
        if (!isSubscribed) return;
        delete root.dataset.keyboard;
        root.style.setProperty('--keyboard-height', '0px');
        root.style.removeProperty('--app-height');
        window.dispatchEvent(new CustomEvent('appKeyboardHide'));
      }).then((h) => {
        hideHandler = h;
      });

      cleanup = () => {
        isSubscribed = false;
        showHandler?.remove?.();
        hideHandler?.remove?.();
      };
    } else {
      const vv = window.visualViewport;
      if (vv) {
        const syncKeyboard = () => {
          const baseHeight = window.innerHeight;
          const kh = Math.max(0, baseHeight - vv.height);
          if (kh > 120) {
            root.dataset.keyboard = 'open';
            root.style.setProperty('--keyboard-height', `${kh}px`);
            root.style.setProperty('--app-height', `${vv.height}px`);
            window.dispatchEvent(new CustomEvent('appKeyboardShow', { detail: { keyboardHeight: kh } }));
          } else {
            delete root.dataset.keyboard;
            root.style.setProperty('--keyboard-height', '0px');
            root.style.removeProperty('--app-height');
            window.dispatchEvent(new CustomEvent('appKeyboardHide'));
          }
        };

        vv.addEventListener('resize', syncKeyboard);
        vv.addEventListener('scroll', syncKeyboard);

        cleanup = () => {
          vv.removeEventListener('resize', syncKeyboard);
          vv.removeEventListener('scroll', syncKeyboard);
        };
      }
    }

    return () => {
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV === 'development') {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      });
      if ('caches' in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
      }
    } else {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          const checkForUpdate = () => {
            if (document.visibilityState === 'visible') reg.update().catch(() => {});
          };
          checkForUpdate();
          document.addEventListener('visibilitychange', checkForUpdate);
          window.addEventListener('online', checkForUpdate);
        })
        .catch(() => {});
      const hadController = !!navigator.serviceWorker.controller;
      let reloadedForUpdate = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloadedForUpdate) return;
        reloadedForUpdate = true;
        window.location.reload();
      });
    }
  }, []);

  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleRejection = (e: PromiseRejectionEvent) => {
      const msg = String(e.reason?.error_message || e.reason?.message || e.reason || '');
      if (
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        /OFFLINE|Failed to fetch|NetworkError|Load failed|WebSocket/i.test(msg)
      ) {
        e.preventDefault();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  useEffect(() => {
    const startupTimer = setTimeout(() => {
      runAutoBackupIfDue().catch(() => {});
    }, 5000);
    const interval = setInterval(() => {
      runAutoBackupIfDue().catch(() => {});
    }, 30 * 60 * 1000);
    return () => {
      clearTimeout(startupTimer);
      clearInterval(interval);
    };
  }, []);

  return (
    <MTProtoProvider>
      {children}
      <ActiveCallOverlay />
      <ToastContainer />
    </MTProtoProvider>
  );
}
