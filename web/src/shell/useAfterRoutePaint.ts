import { useEffect, useState } from 'react';
import { afterRoutePaint } from '@/lib/runtime/afterRoutePaint';
import { preloadSidebarDrawer } from './sidebarDrawer';

/** False until the first route has painted; gates closed overlays that would delay its chunks. */
export function useRoutePainted(): boolean {
  const [painted, setPainted] = useState(false);
  useEffect(() => afterRoutePaint(() => setPainted(true)), []);
  return painted;
}

/** Fetch a closed drawer's chunks once the route has painted. */
export function useSidebarDrawerPreload(closed: boolean, learn: boolean): void {
  useEffect(() => {
    if (!closed) return undefined;
    return afterRoutePaint(() => preloadSidebarDrawer({ learn }));
  }, [closed, learn]);
}
