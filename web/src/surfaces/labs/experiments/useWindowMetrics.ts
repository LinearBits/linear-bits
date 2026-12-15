import { useEffect, useState } from 'react';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';

function sameFlatRecord<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as (keyof T)[];
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]));
}

/**
 * Re-reads window-derived layout metrics on resize, at most once per frame. `read`
 * must be a stable (module-level) function returning a flat record; the previous
 * record is kept while its values are unchanged, so memoized layouts keyed on it hold.
 */
export function useWindowMetrics<T extends object>(read: () => T): T {
  const [metrics, setMetrics] = useState<T>(read);
  useEffect(() => {
    const frame = createAnimationFrameScheduler(() => {
      const next = read();
      setMetrics((current) => (sameFlatRecord(current, next) ? current : next));
    });
    window.addEventListener('resize', frame.schedule);
    return () => {
      window.removeEventListener('resize', frame.schedule);
      frame.cancel();
    };
  }, [read]);
  return metrics;
}
