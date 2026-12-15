import { useEffect, type ReactNode } from 'react';
import { pageTitle, useDocumentTitle } from '@/hooks/usePageSeo';
import { markLearnFirstUsefulContentReady } from '@/lib/performance/learnLoadTiming';

export function WalledTitle({ label }: { label: string }) {
  useDocumentTitle(pageTitle(label));
  return null;
}

export function RouteContentReady({ surface, children }: { surface: string; children: ReactNode }) {
  useEffect(() => {
    markLearnFirstUsefulContentReady(surface);
  }, [surface]);
  return children;
}
