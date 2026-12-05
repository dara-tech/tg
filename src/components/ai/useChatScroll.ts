import { useCallback, useEffect, useRef, useState } from 'react';

export function useChatScroll() {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [isAtBottom, setIsAtBottom] = useState(true);
  const [hasNewMessages, setHasNewMessages] = useState(false);

  const isAtBottomRef = useRef(true);
  const isProgrammaticScroll = useRef(false);
  const rafId = useRef<number | null>(null);

  const checkPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el || isProgrammaticScroll.current) return;

    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distance < 100;

    isAtBottomRef.current = atBottom;
    setIsAtBottom(atBottom);

    if (atBottom) {
      setHasNewMessages(false);
    }
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = containerRef.current;
    if (!el) return;

    if (rafId.current !== null) {
      cancelAnimationFrame(rafId.current);
    }

    rafId.current = requestAnimationFrame(() => {
      isProgrammaticScroll.current = true;
      el.scrollTo({
        top: el.scrollHeight,
        behavior,
      });
      isAtBottomRef.current = true;
      setIsAtBottom(true);
      setHasNewMessages(false);

      requestAnimationFrame(() => {
        isProgrammaticScroll.current = false;
      });
      rafId.current = null;
    });
  }, []);

  const onNewMessage = useCallback(
    (force = false) => {
      if (force || isAtBottomRef.current) {
        scrollToBottom('smooth');
      } else {
        setHasNewMessages(true);
      }
    },
    [scrollToBottom]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    el.addEventListener('scroll', checkPosition, { passive: true });
    return () => el.removeEventListener('scroll', checkPosition);
  }, [checkPosition]);

  useEffect(() => {
    const contentEl = contentRef.current;
    if (!contentEl || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (isAtBottomRef.current && !isProgrammaticScroll.current) {
        scrollToBottom('auto');
      }
    });

    observer.observe(contentEl);
    return () => observer.disconnect();
  }, [scrollToBottom]);

  return {
    containerRef,
    contentRef,
    isAtBottom,
    hasNewMessages,
    scrollToBottom,
    onNewMessage,
    checkPosition,
  };
}
