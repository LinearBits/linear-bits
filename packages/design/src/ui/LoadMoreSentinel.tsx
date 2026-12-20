/**
 * End of a long list: loads the next page as it scrolls near, and stays a plain
 * button for keyboards, screen readers, and browsers without IntersectionObserver.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/InfiniteList.tsx` (Apache-2.0).
 */
import { useEffect, useRef } from 'react';
import { Button } from './formControls';

export interface LoadMoreSentinelProps {
  readonly onLoadMore: () => void;
  /** Rows on screen; each change lets the sentinel fire again, so a failed page waits for a click. */
  readonly loadedCount: number;
  readonly remaining?: number | undefined;
  readonly loading?: boolean | undefined;
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

export function LoadMoreSentinel({
  onLoadMore,
  loadedCount,
  remaining,
  loading = false,
  label = 'Load more',
  className,
}: LoadMoreSentinelProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const loadRef = useRef(onLoadMore);
  loadRef.current = onLoadMore;
  const asked = useRef(false);

  useEffect(() => {
    asked.current = false;
  }, [loadedCount]);

  useEffect(() => {
    const button = ref.current;
    if (!button || loading || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (asked.current || !entries.some((entry) => entry.isIntersecting)) return;
        asked.current = true;
        observer.disconnect();
        loadRef.current();
      },
      { rootMargin: '240px 0px' },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [loadedCount, loading]);

  return (
    <div className="flex justify-center pt-2">
      <Button
        ref={ref}
        tabIndex={0}
        variant="default"
        loading={loading}
        onClick={onLoadMore}
        className={className}
      >
        {label}
        {remaining ? ` (${remaining.toLocaleString()} remaining)` : null}
      </Button>
    </div>
  );
}
