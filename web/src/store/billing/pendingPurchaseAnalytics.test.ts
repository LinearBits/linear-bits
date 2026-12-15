/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearPendingPlanPurchaseAnalytics,
  hasPendingPlanPurchaseAnalytics,
  purchasePlanAnalyticsId,
  storePendingPlanPurchaseAnalytics,
  takePendingPlanPurchaseAnalytics,
} from '@/store/billing/pendingPurchaseAnalytics';

describe('pendingPurchaseAnalytics', () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('round-trips a USD Access purchase and clears the slot', () => {
    storePendingPlanPurchaseAnalytics('pro', 'month', 'access', 'USD');
    expect(takePendingPlanPurchaseAnalytics()).toEqual({
      plan: 'pro',
      interval: 'month',
      priceBook: 'access',
      currency: 'usd',
    });
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE)).toBeNull();
    expect(takePendingPlanPurchaseAnalytics()).toBeNull();
  });

  it('rejects a non-USD currency instead of storing an unverified book', () => {
    storePendingPlanPurchaseAnalytics('pro', 'year', 'standard', 'inr');
    expect(takePendingPlanPurchaseAnalytics()).toBeNull();
  });

  it('does not attribute a checkout return to another account in the same tab', () => {
    storePendingPlanPurchaseAnalytics('pro', 'month', 'standard', 'usd', 'profile-1');
    expect(hasPendingPlanPurchaseAnalytics('profile-2')).toBe(false);
    expect(takePendingPlanPurchaseAnalytics('profile-2')).toBeNull();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE)).toBeNull();
  });

  it('drops a malformed stored payload', () => {
    window.sessionStorage.setItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE, '{"v":1,"plan":"pro"}');
    expect(takePendingPlanPurchaseAnalytics()).toBeNull();
  });

  it('encodes interval on the closed purchase plan id', () => {
    expect(purchasePlanAnalyticsId('pro', 'year')).toBe('pro:year');
    expect(purchasePlanAnalyticsId('credits')).toBe('credits');
  });

  it('clears without reading', () => {
    storePendingPlanPurchaseAnalytics('pro', 'week', 'standard', 'usd');
    clearPendingPlanPurchaseAnalytics();
    expect(takePendingPlanPurchaseAnalytics()).toBeNull();
  });
});
