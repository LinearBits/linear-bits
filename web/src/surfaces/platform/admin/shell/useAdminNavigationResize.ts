import { useEffect, useRef } from 'react';

export function useAdminNavigationResize(closeNavigation: () => void) {
  const mobileNavigationRef = useRef<HTMLElement>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);
  const railTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(min-width: 64rem)');
    let lastNavigationFocus: 'drawer' | 'sidebar' | null = null;
    let frame = 0;
    const rememberFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || target === document.body) return;
      if (target === drawerTriggerRef.current || mobileNavigationRef.current?.contains(target)) {
        lastNavigationFocus = 'drawer';
      } else if (target === railTriggerRef.current || target.closest('#admin-desktop-navigation')) {
        lastNavigationFocus = 'sidebar';
      } else {
        lastNavigationFocus = null;
      }
    };
    const update = () => {
      cancelAnimationFrame(frame);
      if (media.matches && (mobileNavigationRef.current || lastNavigationFocus === 'drawer')) {
        closeNavigation();
        frame = requestAnimationFrame(() => railTriggerRef.current?.focus());
      } else if (!media.matches && lastNavigationFocus === 'sidebar') {
        frame = requestAnimationFrame(() => drawerTriggerRef.current?.focus());
      }
    };
    document.addEventListener('focusin', rememberFocus);
    media.addEventListener('change', update);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', rememberFocus);
      media.removeEventListener('change', update);
    };
  }, [closeNavigation]);

  return { mobileNavigationRef, drawerTriggerRef, railTriggerRef };
}
