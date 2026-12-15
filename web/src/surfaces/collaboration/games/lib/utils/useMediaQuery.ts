import { useEffect, useState } from 'react';

/** Shared, SSR-safe media-query hook. Re-renders when the match state flips. */
export function useMediaQuery(query: string): boolean {
  const normalizedQuery = query.trim();
  const [matches, setMatches] = useState(() =>
    normalizedQuery && typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(normalizedQuery).matches
      : false,
  );

  useEffect(() => {
    if (!normalizedQuery) {
      setMatches(false);
      return;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      setMatches(false);
      return;
    }
    const mql = window.matchMedia(normalizedQuery);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [normalizedQuery]);

  return matches;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Single reactive source of truth for the user's reduced-motion preference.
 * Re-renders when the OS setting flips — use this to gate JS/rAF/WAAPI motion
 * (the CSS layer is handled by `@media (prefers-reduced-motion)`).
 */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY);
}
