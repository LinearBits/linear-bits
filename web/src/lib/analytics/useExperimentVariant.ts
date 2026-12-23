import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

import {
  captureExperimentExposure,
  EXPERIMENT_VARIANTS,
  getExperimentContextVersion,
  peekExperimentVariant,
  rememberExperimentVariant,
  resolveExperimentVariant,
  subscribeExperimentContext,
  type ExperimentKey,
  type ExperimentResolution,
  type ExperimentVariant,
} from './posthogClient';
import { getConsent, subscribeConsent } from '@/lib/consent/consentStore';

export interface ExperimentAssignment<K extends ExperimentKey = ExperimentKey> {
  variant: ExperimentVariant<K>;
  /**
   * Safe to paint: the words (or CTA label) will not blank. An ineligible or
   * unconsented render is control at once; an eligible one paints a remembered
   * arm or control immediately, then remembers a newly assigned arm for the
   * next view instead of swapping this one.
   */
  settled: boolean;
}

type Resolution<K extends ExperimentKey> = ExperimentResolution<K> & {
  scope: string;
  settled: boolean;
};

function consentScope(consentTs: number | undefined, contextVersion: number): string {
  return `${contextVersion}:${consentTs ?? 0}`;
}

function paintReadyResolution<K extends ExperimentKey>(
  key: K,
  scope: string,
  canEvaluate: boolean,
  control: ExperimentVariant<K>,
  runtime?: ReturnType<typeof useAppRuntime>,
): Resolution<K> {
  if (!canEvaluate) {
    return { assigned: false, scope, settled: true, variant: control };
  }
  const peeked = peekExperimentVariant(key, runtime);
  return {
    assigned: peeked != null,
    scope,
    settled: true,
    variant: peeked ?? control,
  };
}

function adoptResolution<K extends ExperimentKey>(
  previous: Resolution<K>,
  next: ExperimentResolution<K>,
  scope: string,
): Resolution<K> {
  // A remembered (or already adopted) arm stays on screen for this view.
  if (previous.assigned) {
    return { ...previous, scope, settled: true };
  }
  // Placeholder control: adopt only a matching assigned control so exposure
  // matches the words. A different arm is remembered for the next view.
  if (next.assigned && next.variant === previous.variant) {
    return { assigned: true, scope, settled: true, variant: next.variant };
  }
  return { assigned: false, scope, settled: true, variant: previous.variant };
}

export function useExperimentAssignment<K extends ExperimentKey>(
  key: K,
  eligible: boolean,
): ExperimentAssignment<K> {
  const runtime = useAppRuntime();
  const control = EXPERIMENT_VARIANTS[key][0] as ExperimentVariant<K>;
  const getConsentSnapshot = useCallback(() => getConsent(runtime), [runtime]);
  const subscribeExp = useCallback(
    (listener: () => void) => subscribeExperimentContext(listener, runtime),
    [runtime],
  );
  const getExpVersion = useCallback(() => getExperimentContextVersion(runtime), [runtime]);
  const consent = useSyncExternalStore(subscribeConsent, getConsentSnapshot, () => null);
  const contextVersion = useSyncExternalStore(subscribeExp, getExpVersion, () => 0);
  const canEvaluate = eligible && consent?.analytics === true;
  const scope = consentScope(consent?.analytics ? consent.ts : 0, contextVersion);
  const [resolution, setResolution] = useState<Resolution<K>>(() => {
    const initialConsent = getConsent(runtime);
    return paintReadyResolution(
      key,
      consentScope(
        initialConsent?.analytics ? initialConsent.ts : 0,
        getExperimentContextVersion(runtime),
      ),
      eligible && initialConsent?.analytics === true,
      control,
      runtime,
    );
  });
  const currentResolution = useMemo<Resolution<K>>(() => {
    if (resolution.scope === scope) return resolution;
    if (!canEvaluate) {
      return { assigned: false, scope, settled: true, variant: control };
    }
    return { assigned: false, scope, settled: true, variant: resolution.variant };
  }, [canEvaluate, control, resolution, scope]);

  const variantQuery = useQuery(
    {
      queryKey: ['experiment-variant', key, scope],
      queryFn: async ({ signal }) => {
        const nextResolution = await resolveExperimentVariant(key, runtime);
        if (!signal.aborted && nextResolution.assigned) {
          rememberExperimentVariant(key, nextResolution.variant, runtime);
        }
        return nextResolution;
      },
      enabled: canEvaluate,
      staleTime: Infinity,
    },
    runtime.queryClient,
  );

  useEffect(() => {
    if (!canEvaluate) {
      setResolution({ assigned: false, scope, settled: true, variant: control });
      return;
    }

    setResolution((previous) => {
      if (previous.assigned) return { ...previous, scope, settled: true };
      return paintReadyResolution(key, scope, true, control, runtime);
    });
  }, [canEvaluate, control, key, runtime, scope]);

  useEffect(() => {
    const nextResolution = variantQuery.data;
    if (!canEvaluate || !nextResolution) return;
    setResolution((previous) => adoptResolution(previous, nextResolution, scope));
  }, [canEvaluate, key, scope, variantQuery.data]);

  useEffect(() => {
    if (!canEvaluate || !currentResolution.assigned) return;
    captureExperimentExposure(key, currentResolution.variant, runtime);
  }, [canEvaluate, currentResolution.assigned, currentResolution.variant, key, runtime, scope]);

  return canEvaluate
    ? { variant: currentResolution.variant, settled: currentResolution.settled }
    : { variant: control, settled: true };
}

export function useExperimentVariant<K extends ExperimentKey>(
  key: K,
  eligible: boolean,
): ExperimentVariant<K> {
  return useExperimentAssignment(key, eligible).variant;
}
