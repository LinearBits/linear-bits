import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BillingInterval } from '@linearbits/shared/billing/types';
import {
  capturePromoCode,
  clearPendingPromoCode,
  normalizePromoCode,
  parkPromoCode,
  pendingPromoCode,
} from '@/lib/analytics/acquisitionCampaign';
import { fetchPromoCodePreview } from '@/platform/api/billingApi';
import { useAuthOptional } from '@/platform/session/authContext';
import type { PlanCheckoutPromo } from '../checkout/usePlanCheckout';
import { promoAppliesTo, type AppliedPromo } from './promoCode';

type PromoCodeState =
  | { status: 'idle' }
  | { status: 'checking'; code: string }
  | { status: 'applied'; promo: AppliedPromo }
  | { status: 'invalid'; code: string; message: string; reason?: string };

export interface PromoCodeController extends PlanCheckoutPromo {
  state: PromoCodeState;
  /** The applied code when it covers this plan + cycle. */
  appliedFor: (planId: string, interval: BillingInterval) => AppliedPromo | null;
  apply: (raw: string) => void;
  clear: () => void;
}

/**
 * Refusals that only hold for the plan or cycle on screen: the code stays
 * parked and is checked again when the visitor picks another cycle.
 */
const ELIGIBILITY_REASONS = new Set(['plan_not_eligible', 'interval_not_eligible']);

const MALFORMED_MESSAGE = 'Promo codes are 3–32 letters, numbers, dashes or underscores.';
const UNREACHABLE_MESSAGE = 'We could not check that code just now. Try again in a moment.';

function appliedFromPreview(preview: {
  code: string;
  trial_days: number;
  headline: string;
  description?: string;
  plan_ids?: string[];
  intervals?: BillingInterval[];
}): AppliedPromo {
  return {
    code: preview.code.toUpperCase(),
    trialDays: preview.trial_days,
    headline: preview.headline || `First ${preview.trial_days} days free`,
    description: preview.description ?? '',
    planIds: Array.isArray(preview.plan_ids) ? preview.plan_ids : [],
    intervals: Array.isArray(preview.intervals) ? preview.intervals : [],
  };
}

/**
 * Whether a `?promo=` code is parked for this visit, read once per surface so
 * the opening cycle does not move under the visitor. Feeds `defaultCycle`.
 */
export function useParkedPromoCode(enabled = true): boolean {
  const [parked] = useState(() => {
    if (!enabled) return false;
    capturePromoCode();
    return pendingPromoCode() !== null;
  });
  return parked;
}

/**
 * The promo code on one pricing surface: the code a `?promo=` link parked is
 * applied on its own, a typed code is previewed against the plan and cycle on
 * screen, and the answer feeds both the field and {@link usePlanCheckout}.
 *
 * `enabled` is false where checkout cannot start (a paying member, staff, a
 * blocked catalog); the parked code is then left alone for a later surface.
 */
export function usePromoCode({
  planId,
  interval,
  enabled = true,
}: {
  planId: string | null | undefined;
  interval: BillingInterval;
  enabled?: boolean;
}): PromoCodeController {
  const auth = useAuthOptional();
  // Per-customer and new-customer checks read the session, so a sign-in in
  // the middle of a visit must re-check the code for the new account.
  const accountKey = auth?.profile && !auth.isAnonymous ? auth.profile.id : 'guest';
  // A parked code is about to be checked: report it pending from the first
  // render, so a checkout resumed in the same commit (a guest back from sign-in)
  // waits for the answer instead of opening Stripe without the code.
  const [state, setState] = useState<PromoCodeState>(() => {
    if (!enabled) return { status: 'idle' };
    capturePromoCode();
    const parked = pendingPromoCode();
    return parked ? { status: 'checking', code: parked } : { status: 'idle' };
  });
  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const planIdRef = useRef(planId);
  planIdRef.current = planId;
  const intervalRef = useRef(interval);
  intervalRef.current = interval;

  const check = useCallback(async (code: string, audienceRetries = 0) => {
    const request = ++requestRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: 'checking', code });
    const result = await fetchPromoCodePreview(
      code,
      planIdRef.current,
      intervalRef.current,
      controller.signal,
    );
    if (request !== requestRef.current || controller.signal.aborted) return;
    abortRef.current = null;
    if (!result.ok) {
      if ((result as { reason?: string }).reason === 'aborted') return;
      // A sign-in landing mid-request cancels reads made for the old session;
      // ask again as the new one rather than reporting the code unreachable.
      if (result.reason === 'audience-changed') {
        if (audienceRetries < 2) {
          void check(code, audienceRetries + 1);
          return;
        }
        setState({ status: 'invalid', code, message: UNREACHABLE_MESSAGE, reason: 'unreachable' });
        return;
      }
      if (result.status === 404) {
        clearPendingPromoCode(code);
        setState({ status: 'invalid', code, message: 'That promo code does not exist.' });
        return;
      }
      setState({ status: 'invalid', code, message: UNREACHABLE_MESSAGE, reason: 'unreachable' });
      return;
    }
    const preview = result.data;
    if (!preview) {
      setState({ status: 'invalid', code, message: UNREACHABLE_MESSAGE, reason: 'unreachable' });
      return;
    }
    if (preview.valid) {
      const applied = appliedFromPreview(preview);
      // Parked so it survives sign-in and the OAuth round trip.
      parkPromoCode(applied.code);
      setState({ status: 'applied', promo: applied });
      return;
    }
    const reason = typeof preview.reason === 'string' ? preview.reason : undefined;
    if (!reason || (!ELIGIBILITY_REASONS.has(reason) && reason !== 'already_subscribed')) {
      clearPendingPromoCode(code);
    }
    setState({
      status: 'invalid',
      code,
      message: preview.message?.trim() || 'That promo code cannot be used.',
      ...(reason ? { reason } : {}),
    });
  }, []);

  const apply = useCallback(
    (raw: string) => {
      const code = normalizePromoCode(raw);
      if (!code) {
        requestRef.current++;
        abortRef.current?.abort();
        setState({ status: 'invalid', code: raw.trim().toUpperCase(), message: MALFORMED_MESSAGE });
        return;
      }
      void check(code);
    },
    [check],
  );

  const clear = useCallback(() => {
    requestRef.current++;
    abortRef.current?.abort();
    clearPendingPromoCode();
    setState({ status: 'idle' });
  }, []);

  const onRejected = useCallback((message: string) => {
    setState((current) => {
      const code =
        current.status === 'applied'
          ? current.promo.code
          : current.status === 'idle'
            ? ''
            : current.code;
      if (code) clearPendingPromoCode(code);
      return { status: 'invalid', code, message };
    });
  }, []);

  // A parked code (from this URL or an earlier landing) applies on its own
  // once the plan is known.
  const autoAppliedRef = useRef(false);
  useEffect(() => {
    if (!enabled || !planId || autoAppliedRef.current) return;
    autoAppliedRef.current = true;
    capturePromoCode();
    const parked = pendingPromoCode();
    if (parked) void check(parked);
  }, [enabled, planId, check]);

  // Re-check for a new account, and when a cycle-only refusal meets a new cycle.
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastAccountRef = useRef(accountKey);
  useEffect(() => {
    if (!enabled) return;
    if (lastAccountRef.current === accountKey) return;
    lastAccountRef.current = accountKey;
    const current = stateRef.current;
    if (current.status === 'applied') void check(current.promo.code);
    else if (current.status === 'checking') void check(current.code);
    else if (current.status === 'invalid' && current.reason && normalizePromoCode(current.code)) {
      void check(current.code);
    }
  }, [accountKey, enabled, check]);

  const lastIntervalRef = useRef(interval);
  const lastPlanIdRef = useRef(planId);
  useEffect(() => {
    const intervalChanged = lastIntervalRef.current !== interval;
    const planChanged =
      lastPlanIdRef.current !== null &&
      lastPlanIdRef.current !== undefined &&
      lastPlanIdRef.current !== planId;
    lastIntervalRef.current = interval;
    lastPlanIdRef.current = planId;
    if (!intervalChanged && !planChanged) return;
    const current = stateRef.current;
    if (
      enabled &&
      planId &&
      current.status === 'invalid' &&
      current.reason &&
      ELIGIBILITY_REASONS.has(current.reason)
    ) {
      void check(current.code);
    }
  }, [interval, planId, enabled, check]);

  useEffect(() => {
    if (
      !enabled &&
      (stateRef.current.status === 'checking' || stateRef.current.status === 'applied')
    ) {
      requestRef.current += 1;
      abortRef.current?.abort();
      setState({ status: 'idle' });
    }
  }, [enabled]);

  useEffect(
    () => () => {
      requestRef.current += 1;
      autoAppliedRef.current = false;
      abortRef.current?.abort();
    },
    [],
  );

  const applied = state.status === 'applied' ? state.promo : null;
  const pending = state.status === 'checking';
  return useMemo<PromoCodeController>(
    () => ({
      state,
      pending,
      apply,
      clear,
      onRejected,
      appliedFor: (plan, cycle) => (promoAppliesTo(applied, plan, cycle) ? applied : null),
      codeFor: (plan, cycle) =>
        promoAppliesTo(applied, plan, cycle) ? (applied?.code ?? null) : null,
    }),
    [state, pending, apply, clear, onRejected, applied],
  );
}
