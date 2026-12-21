import { useEffect, useState } from 'react';

/**
 * True from the first time `open` is set and the overlay's chunk has settled.
 * Mounting it sooner would suspend on an empty fallback, which React then holds
 * for 300ms. A failed load mounts too, so the overlay's error boundary sees it.
 */
export function useMountOnceLoaded(open: boolean, load: () => Promise<unknown>): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!open || mounted) return;
    const mount = () => setMounted(true);
    load().then(mount, mount);
  }, [open, mounted, load]);
  return mounted;
}
