import type { BillingInterval, BillingPriceBook } from '@linearbits/shared/billing/types';
import type { AnalyticsPlan } from '@/lib/analytics/track';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type PendingPlanPurchaseAnalytics = {
  plan: 'starter' | 'pro';
  interval: BillingInterval;
  priceBook: BillingPriceBook;
  currency: 'usd';
  profileId?: string;
};

type StoredPlanPurchaseAnalytics = PendingPlanPurchaseAnalytics & { v: 1 };

export function clearPendingPlanPurchaseAnalytics(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE);
  } catch {
    return;
  }
}

export function storePendingPlanPurchaseAnalytics(
  plan: 'starter' | 'pro',
  interval: BillingInterval,
  priceBook: BillingPriceBook,
  currency: string,
  profileId?: string | null,
): void {
  clearPendingPlanPurchaseAnalytics();
  if (typeof window === 'undefined' || currency.toLowerCase() !== 'usd') return;
  const value: StoredPlanPurchaseAnalytics = {
    v: 1,
    plan,
    interval,
    priceBook,
    currency: 'usd',
    ...(profileId ? { profileId } : {}),
  };
  try {
    window.sessionStorage.setItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE, JSON.stringify(value));
  } catch {
    return;
  }
}

/** Closed `plan` value for checkout_start / purchase (`pro:year`). */
export function purchasePlanAnalyticsId(
  plan: 'starter' | 'pro' | string,
  interval?: PendingPlanPurchaseAnalytics['interval'] | null,
): AnalyticsPlan {
  if (plan === 'pro' && interval === 'week') return 'pro:week';
  if (plan === 'pro' && interval === 'month') return 'pro:month';
  if (plan === 'pro' && interval === 'year') return 'pro:year';
  if (plan === 'starter' && interval === 'week') return 'starter:week';
  if (plan === 'starter' && interval === 'month') return 'starter:month';
  if (plan === 'starter' && interval === 'year') return 'starter:year';
  if (plan === 'credits') return 'credits';
  if (plan === 'free') return 'free';
  if (plan === 'starter') return 'starter';
  return 'pro';
}

function readStoredPurchase(): PendingPlanPurchaseAnalytics | null {
  if (typeof window === 'undefined') return null;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredPlanPurchaseAnalytics>;
    if (
      value.v !== 1 ||
      (value.plan !== 'starter' && value.plan !== 'pro') ||
      (value.interval !== 'week' && value.interval !== 'month' && value.interval !== 'year') ||
      (value.priceBook !== 'standard' && value.priceBook !== 'access') ||
      value.currency !== 'usd' ||
      (value.profileId !== undefined &&
        (typeof value.profileId !== 'string' || !value.profileId.trim()))
    ) {
      return null;
    }
    return {
      plan: value.plan,
      interval: value.interval,
      priceBook: value.priceBook,
      currency: value.currency,
      ...(value.profileId ? { profileId: value.profileId } : {}),
    };
  } catch {
    return null;
  }
}

/** True when this tab started a plan checkout that has not been counted yet. */
export function hasPendingPlanPurchaseAnalytics(profileId?: string | null): boolean {
  const purchase = readStoredPurchase();
  return (
    !!purchase && (profileId === undefined || (!!profileId && purchase.profileId === profileId))
  );
}

export function takePendingPlanPurchaseAnalytics(
  profileId?: string | null,
): PendingPlanPurchaseAnalytics | null {
  const value = readStoredPurchase();
  clearPendingPlanPurchaseAnalytics();
  if (profileId === undefined) return value;
  return profileId && value?.profileId === profileId ? value : null;
}
