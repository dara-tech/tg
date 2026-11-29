'use client';
import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { MTProtoProvider } from '@/providers/MTProtoProvider';
import { ToastContainer }  from '@/components/ui/Toast';
import { ActiveCallOverlay } from '@/components/call/ActiveCallOverlay';
import { ACCENT_COLORS, BG_THEMES, KHMER_FONTS, useUIStore } from '@/store/ui.store';

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const theme = useUIStore((s) => s.theme);
  const accent = useUIStore((s) => s.accent);
  const khmerFont = useUIStore((s) => s.khmerFont);

  useEffect(() => {
    const root = document.documentElement;
    const safeTheme = BG_THEMES[theme] ? theme : 'black';
    root.dataset.theme = safeTheme;
    root.style.removeProperty('background-color');
    document.body.style.removeProperty('background-color');

    if (safeTheme === 'manga') {
      // Manga UI requires strict monochrome ink consistency across all elements
      root.style.setProperty('--tg-blue', '#000000');
      root.style.setProperty('--tg-blue-rgb', '0 0 0');
      root.style.setProperty('--tg-blue-dark', '#18181B');
      root.style.setProperty('--tg-blue-dark-rgb', '24 24 27');
      root.style.setProperty('--tg-bubble', '#000000');
      root.style.setProperty('--tg-bubble-rgb', '0 0 0');
    } else {
      const colors = ACCENT_COLORS[accent] ?? ACCENT_COLORS.purple;
      root.style.setProperty('--tg-blue', colors.primary);
      root.style.setProperty('--tg-blue-rgb', hexToRgb(colors.primary));
      root.style.setProperty('--tg-blue-dark', colors.dark);
      root.style.setProperty('--tg-blue-dark-rgb', hexToRgb(colors.dark));
      root.style.setProperty('--tg-bubble', colors.primary);
      root.style.setProperty('--tg-bubble-rgb', hexToRgb(colors.primary));
    }
  }, [theme, accent]);

  useEffect(() => {
    let cancelled = false;
    const root = document.documentElement;
    const fontMeta = KHMER_FONTS[khmerFont] ?? KHMER_FONTS.hanuman;
    const familyStack = `"ActiveKhmerFont", "Google Sans", "Google Sans Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Krasar", "Kantumruy Pro", sans-serif`;
    root.style.setProperty('--tg-khmer-font', '"ActiveKhmerFont"');
    document.body.style.fontFamily = familyStack;

    const styleId = 'tg-khmer-font-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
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

    // Prevent iOS WebKit accidental window scroll
    const preventScroll = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    };
    window.addEventListener('scroll', preventScroll, { passive: true });

    let cleanup: (() => void) | undefined;

    if (Capacitor.isNativePlatform()) {
      let isSubscribed = true;
      let showHandler: any = null;
      let hideHandler: any = null;

      Keyboard.addListener('keyboardWillShow', (info) => {
        if (!isSubscribed) return;
        preventScroll();
        root.dataset.keyboard = 'open';
        root.style.setProperty('--keyboard-height', `${info.keyboardHeight}px`);
        window.dispatchEvent(new CustomEvent('appKeyboardShow', { detail: info }));
      }).then((h) => {
        showHandler = h;
      });

      Keyboard.addListener('keyboardWillHide', () => {
        if (!isSubscribed) return;
        preventScroll();
        delete root.dataset.keyboard;
        root.style.setProperty('--keyboard-height', '0px');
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
          preventScroll();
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
        window.addEventListener('focusin', syncKeyboard);
        window.addEventListener('focusout', syncKeyboard);

        cleanup = () => {
          vv.removeEventListener('resize', syncKeyboard);
          vv.removeEventListener('scroll', syncKeyboard);
          window.removeEventListener('focusin', syncKeyboard);
          window.removeEventListener('focusout', syncKeyboard);
        };
      }
    }

    return () => {
      window.removeEventListener('scroll', preventScroll);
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
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return (
    <MTProtoProvider>
      {children}
      <ActiveCallOverlay />
      <ToastContainer />
    </MTProtoProvider>
  );
}
