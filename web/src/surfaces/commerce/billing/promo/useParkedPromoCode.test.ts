/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { clearPendingPromoCode, parkPromoCode } from '@/lib/analytics/acquisitionCampaign';
import { useParkedPromoCode } from './usePromoCode';

// Every pricing surface's own test mocks this hook; this one reads the real
// URL and storage, which is what moves the default cycle off weekly.
describe('useParkedPromoCode', () => {
  afterEach(() => {
    clearPendingPromoCode();
    window.history.replaceState({}, '', '/');
  });

  it('is false with no ?promo= and nothing parked', () => {
    expect(renderHook(() => useParkedPromoCode()).result.current).toBe(false);
  });

  it('parks and reports a ?promo= code from the URL', () => {
    window.history.replaceState({}, '', '/pricing?promo=freemonth');
    expect(renderHook(() => useParkedPromoCode()).result.current).toBe(true);
  });

  it('reports a code parked earlier in the visit', () => {
    parkPromoCode('FREEMONTH');
    expect(renderHook(() => useParkedPromoCode()).result.current).toBe(true);
  });

  it('stays false where the surface cannot sell', () => {
    parkPromoCode('FREEMONTH');
    expect(renderHook(() => useParkedPromoCode(false)).result.current).toBe(false);
  });

  it('keeps its first answer for the life of the surface', () => {
    const { result, rerender } = renderHook(() => useParkedPromoCode());
    expect(result.current).toBe(false);
    parkPromoCode('FREEMONTH');
    rerender();
    expect(result.current).toBe(false);
  });
});
