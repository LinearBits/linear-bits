import type { MutableRefObject } from 'react';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { allSyncs } from '@/store/persistence/sync';
import {
  hydrateSyncEngines,
  retryBackgroundHydrate,
  scheduleIdle,
} from '@/hooks/learningSyncHydrator';

export function startLearningBackgroundHydrate(
  engines: ReturnType<typeof allSyncs>,
  pendingBackgroundRef: MutableRefObject<ReturnType<typeof allSyncs>>,
  backgroundWarnedRef: MutableRefObject<boolean>,
  push: (message: string, tone: 'warn' | 'bad') => void,
): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  pendingBackgroundRef.current = engines;

  const retryFailed = (failed: ReturnType<typeof allSyncs>) => {
    if (signal.aborted) return;
    pendingBackgroundRef.current = failed;
    retryBackgroundHydrate(
      failed,
      () => signal.aborted,
      0,
      signal,
      (remaining) => {
        pendingBackgroundRef.current = remaining;
        if (remaining.length > 0 && !backgroundWarnedRef.current) {
          backgroundWarnedRef.current = true;
          push('Some saved work didn’t load. Retrying…', 'warn');
        }
      },
    );
  };

  const cancelIdle = scheduleIdle(() => {
    if (signal.aborted) return;
    void hydrateSyncEngines(engines, 'replace').then(
      (results) => retryFailed(engines.filter((_, index) => !results[index])),
      (err: unknown) => {
        reportCrash(err, { where: 'learning-sync-background-hydrate' });
        retryFailed(engines);
      },
    );
  });
  return () => {
    controller.abort();
    cancelIdle();
  };
}
