import { useCallback, useEffect, useRef, useState } from 'react';
import { startCheckout } from '@linearbits/shared/api/billingApi';
import { safeExternalBillingUrl } from '@linearbits/shared/billing/helpers';
import type { BillingInterval, BillingPriceBook, PlanId } from '@linearbits/shared/billing/types';
import { createCheckoutAttemptKey } from '@/platform/api/billingApi';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useLandingViewerState } from '@/shell/landing/useLandingViewerState';

export interface BillingCheckoutApi {
  startProCheckout: () => Promise<void>;
  startPlanCheckout: (
    planId: PlanId,
    interval?: BillingInterval,
    expectedPriceBook?: BillingPriceBook,
  ) => Promise<void>;
  busy: boolean;
  error: string | null;
}

export function useBillingCheckout(): BillingCheckoutApi {
  const { signedIn } = useLandingViewerState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  const attemptRef = useRef<{ intent: string; key: string } | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const startPlanCheckout = useCallback(
    async (
      planId: PlanId,
      interval: BillingInterval = 'month',
      expectedPriceBook?: BillingPriceBook,
    ) => {
      if (!signedIn) {
        openAuthDialog({ tab: 'signup', source: 'landing-pricing' });
        return;
      }
      if (busyRef.current) return;
      busyRef.current = true;
      setError(null);
      setBusy(true);

      const intent = `${planId}:${interval}:${expectedPriceBook ?? ''}`;
      if (attemptRef.current?.intent !== intent) {
        attemptRef.current = { intent, key: createCheckoutAttemptKey() };
      }
      const attemptKey = attemptRef.current.key;
      const origin = typeof location === 'undefined' ? '' : location.origin;

      try {
        const res = await startCheckout(
          planId,
          interval,
          {
            success_url: `${origin}/learn?billing=success`,
            cancel_url: `${origin}/pricing?billing=cancel`,
          },
          'hosted',
          attemptKey,
          expectedPriceBook,
        );
        if (!aliveRef.current) return;
        const safeUrl = res.ok ? safeExternalBillingUrl(res.data.url) : null;
        if (safeUrl) {
          attemptRef.current = null;
          window.location.assign(safeUrl);
          return;
        }
        attemptRef.current = null;
        setError(res.ok ? 'Could not start checkout.' : res.error);
      } catch {
        if (aliveRef.current) {
          attemptRef.current = null;
          setError('Could not reach billing service. Please try again.');
        }
      } finally {
        busyRef.current = false;
        if (aliveRef.current) setBusy(false);
      }
    },
    [signedIn],
  );

  const startProCheckout = useCallback(
    () => startPlanCheckout('pro', 'month'),
    [startPlanCheckout],
  );

  return { startProCheckout, startPlanCheckout, busy, error };
}
