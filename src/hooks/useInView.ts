import { useEffect, useRef, useState } from 'react';

/**
 * Becomes true once the element is within `rootMargin` of the viewport, then stops observing.
 * Used to defer avatar/media RPCs for offscreen or clipped (collapsed drawer, hidden tab) rows.
 */
export function useInView<T extends Element>(rootMargin = '320px') {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState<boolean>(
    () => typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (inView) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  return { ref, inView };
}
