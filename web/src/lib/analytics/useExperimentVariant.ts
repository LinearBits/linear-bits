import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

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
): Resolution<K> {
  if (!canEvaluate) {
    return { assigned: false, scope, settled: true, variant: control };
  }
  const peeked = peekExperimentVariant(key);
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
  const control = EXPERIMENT_VARIANTS[key][0] as ExperimentVariant<K>;
  const consent = useSyncExternalStore(subscribeConsent, getConsent, () => null);
  const contextVersion = useSyncExternalStore(
    subscribeExperimentContext,
    getExperimentContextVersion,
    () => 0,
  );
  const canEvaluate = eligible && consent?.analytics === true;
  const scope = consentScope(consent?.analytics ? consent.ts : 0, contextVersion);
  const [resolution, setResolution] = useState<Resolution<K>>(() => {
    const initialConsent = getConsent();
    return paintReadyResolution(
      key,
      consentScope(
        initialConsent?.analytics ? initialConsent.ts : 0,
        getExperimentContextVersion(),
      ),
      eligible && initialConsent?.analytics === true,
      control,
    );
  });
  const currentResolution = useMemo<Resolution<K>>(() => {
    if (resolution.scope === scope) return resolution;
    if (!canEvaluate) {
      return { assigned: false, scope, settled: true, variant: control };
    }
    return { assigned: false, scope, settled: true, variant: resolution.variant };
  }, [canEvaluate, control, resolution, scope]);

  useEffect(() => {
    let active = true;
    if (!canEvaluate) {
      setResolution({ assigned: false, scope, settled: true, variant: control });
      return () => {
        active = false;
      };
    }

    setResolution((previous) => {
      if (previous.assigned) return { ...previous, scope, settled: true };
      return paintReadyResolution(key, scope, true, control);
    });

    void resolveExperimentVariant(key)
      .then((nextResolution) => {
        if (!active) return;
        if (nextResolution.assigned) {
          rememberExperimentVariant(key, nextResolution.variant);
        }
        setResolution((previous) => adoptResolution(previous, nextResolution, scope));
      })
      // The painted placeholder is already settled; a failed lookup keeps it.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [canEvaluate, control, key, scope]);

  useEffect(() => {
    if (!canEvaluate || !currentResolution.assigned) return;
    captureExperimentExposure(key, currentResolution.variant);
  }, [canEvaluate, currentResolution.assigned, currentResolution.variant, key, scope]);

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
