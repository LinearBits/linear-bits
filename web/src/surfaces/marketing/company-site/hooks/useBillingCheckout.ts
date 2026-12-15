import { useCallback, useEffect, useRef, useState } from 'react';
import { startCheckout } from '@linearbits/shared';
import {
  createCheckoutAttemptKey,
  safeExternalBillingUrl,
  type BillingInterval,
  type BillingPriceBook,
  type PlanId,
} from '@linearbits/shared/billing';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

export interface BillingCheckoutApi {
  /** Stripe checkout for Linear Job Pro; unsigned visitors go to sign-in first. */
  startProCheckout: () => Promise<void>;
  /** Parameterized plan checkout for live catalog options. */
  startPlanCheckout: (
    planId: PlanId,
    interval?: BillingInterval,
    expectedPriceBook?: BillingPriceBook,
  ) => Promise<void>;
  busy: boolean;
  error: string | null;
}

export function useBillingCheckout(): BillingCheckoutApi {
  const { signedIn, appUrl, jobUrl } = useSession();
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
        window.location.assign(appUrl('/learn'));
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

      try {
        const res = await startCheckout(
          planId,
          interval,
          {
            success_url: jobUrl('/hub?billing=success'),
            cancel_url: jobUrl('/hub?billing=cancel'),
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
    [signedIn, appUrl, jobUrl],
  );

  const startProCheckout = useCallback(
    () => startPlanCheckout('pro', 'month'),
    [startPlanCheckout],
  );

  return { startProCheckout, startPlanCheckout, busy, error };
}
