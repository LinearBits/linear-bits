/**
 * The prep canvas's small-viewport fallback, loaded only when it shows, and
 * the viewport hook the board and console read without pulling the prep
 * sections in with it.
 */
import { lazy, Suspense, useEffect, useState } from 'react';

/** True below the given effective CSS viewport width. */
export function useViewportBelow(px: number): boolean {
  const query = `(max-width: ${px - 1}px)`;
  const [below, setBelow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia(query);
    const onChange = () => setBelow(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return below;
}

const PrepLinearFallbackView = lazy(() =>
  import('./PrepLinearFallbackView').then((m) => ({ default: m.PrepLinearFallbackView })),
);

export function PrepLinearFallback() {
  return (
    <Suspense fallback={null}>
      <PrepLinearFallbackView />
    </Suspense>
  );
}
