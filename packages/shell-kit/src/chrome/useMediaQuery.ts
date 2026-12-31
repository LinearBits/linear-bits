import { useEffect, useState } from 'react';

function subscribeMediaQuery(
  mql: MediaQueryList,
  listener: (event: MediaQueryListEvent) => void,
): () => void {
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}

export function useMediaQuery(query: string): boolean {
  const normalizedQuery = query.trim();
  const [matches, setMatches] = useState(() =>
    normalizedQuery && typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(normalizedQuery).matches
      : false,
  );

  useEffect(() => {
    if (
      !normalizedQuery ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      setMatches(false);
      return;
    }
    const mql = window.matchMedia(normalizedQuery);
    const onChange = () => setMatches(mql.matches);
    onChange();
    return subscribeMediaQuery(mql, onChange);
  }, [normalizedQuery]);

  return matches;
}

export function useIsMobile(): boolean {
  return useMediaQuery('(max-width: 767px)');
}
