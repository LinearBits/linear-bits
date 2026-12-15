import { useEffect, useRef } from 'react';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';

/**
 * Keep a lab page's state in step with its URL sub-path.
 *
 * Every experiment page had its own copy of this: run `sync` once on mount,
 * again on `popstate` (browser back/forward), and again on in-app navigation via
 * `subscribeAppUrl`. The copies drifted — some forgot one of the two sources, and
 * several closed over stale state because `sync` sat in the dependency array,
 * which is how adding a DP note started landing on the wrong card.
 *
 * `sync` is read through a ref, so callers can pass an inline closure over
 * current state without re-subscribing on every render.
 */
export function useAppUrlSync(sync: () => void): void {
  const syncRef = useRef(sync);
  syncRef.current = sync;

  useEffect(() => {
    const run = () => syncRef.current();
    run();
    window.addEventListener('popstate', run);
    const unsubscribe = subscribeAppUrl(run);
    return () => {
      window.removeEventListener('popstate', run);
      unsubscribe();
    };
  }, []);
}
