/** @vitest-environment happy-dom */
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { useLockViewEvent } from './useLockViewEvent';

type DataLayerWindow = Window & { dataLayer?: unknown[] };

function lockViews() {
  const layer = (window as DataLayerWindow).dataLayer ?? [];
  return layer.filter(
    (entry): entry is { event: string; reason?: string; feature?: string } =>
      typeof entry === 'object' &&
      entry !== null &&
      (entry as { event?: string }).event === 'lock_view',
  );
}

function Probe({ reason }: { reason: 'sign-in' | 'token' | 'plan' | null }) {
  useLockViewEvent(reason);
  return null;
}

beforeEach(() => {
  window.localStorage.clear();
  delete (window as unknown as Record<string, unknown>).__lpConsent;
  (window as DataLayerWindow).dataLayer = [];
  resetConsentForTests();
  setConsent(true);
});

describe('useLockViewEvent', () => {
  // A viewer whose allowance already covers the price was not walled — they
  // were handed a button that opens the thing. Counting that as a lock would
  // inflate the wall count and blur the two denials this metric exists to
  // separate. (The analytics contract cannot carry it either: `reason` in
  // lib/analytics/track.ts is 'sign-in' | 'plan'.)
  it('says nothing when the viewer can simply spend a token', () => {
    render(<Probe reason="token" />);
    expect(lockViews()).toEqual([]);
  });

  it('reports the token offer as a plan denial once the allowance is spent', () => {
    const view = render(<Probe reason="token" />);
    view.rerender(<Probe reason="plan" />);
    expect(lockViews().map((entry) => entry.reason)).toEqual(['plan']);
  });

  it('reports the tier that would clear the lock', () => {
    render(<Probe reason="plan" />);
    expect(lockViews()).toEqual([{ event: 'lock_view', reason: 'plan' }]);
  });

  it('says nothing when the surface withholds nothing', () => {
    render(<Probe reason={null} />);
    expect(lockViews()).toEqual([]);
  });

  it('counts one lock once, however many times it rerenders', () => {
    // Otherwise the metric measures React, not demand.
    const view = render(<Probe reason="sign-in" />);
    view.rerender(<Probe reason="sign-in" />);
    view.rerender(<Probe reason="sign-in" />);
    expect(lockViews()).toHaveLength(1);
  });

  it('reports again when a sign-in denial becomes a plan denial', () => {
    // A different lock was met, not the same one redrawn: the visitor signed in
    // and hit the subscription boundary, which is the funnel step we are here
    // to see.
    const view = render(<Probe reason="sign-in" />);
    view.rerender(<Probe reason="plan" />);
    expect(lockViews().map((entry) => entry.reason)).toEqual(['sign-in', 'plan']);
  });

  it('stays silent without analytics consent', () => {
    setConsent(false);
    render(<Probe reason="plan" />);
    expect(lockViews()).toEqual([]);
  });
});
