/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

/**
 * The plan decision itself is FeaturePlanGate's (tested there). This pins which
 * visits go through it: the host's own board does, joining a room does not.
 */
const planGate = vi.hoisted(() => ({ locked: false as boolean | string }));
vi.mock('@/surfaces/learning/learn/premium/FeaturePlanGate', () => ({
  FeaturePlanGate: ({
    feature,
    bypass,
    children,
  }: {
    feature: string;
    bypass?: boolean;
    children: ReactNode;
  }) => (
    <div data-testid="plan-gate" data-feature={feature} data-bypass={String(Boolean(bypass))}>
      {(planGate.locked === true || planGate.locked === feature) && !bypass
        ? 'Plan wall'
        : children}
    </div>
  ),
}));
import { InterviewAccountGate } from './InterviewAccountGate';
import { clearGuestInviteToken } from '@/store/session/guestInviteToken';

function renderGate() {
  return render(
    <InterviewAccountGate>
      <div>Interview canvas</div>
    </InterviewAccountGate>,
  );
}

describe('InterviewAccountGate', () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    planGate.locked = false;
    clearGuestInviteToken();
    window.history.replaceState(null, '', '/interview');
  });

  it('mounts the stage for an anonymous visitor on the plain route', () => {
    renderGate();
    expect(screen.getByText('Interview canvas')).toBeTruthy();
    expect(screen.queryByText('Sign in free to create a board.')).toBeNull();
  });

  it('mounts the stage for the tools and board views alike', () => {
    for (const path of ['/interview?view=tools', '/interview?view=ideas', '/interview/board']) {
      window.history.replaceState(null, '', path);
      const { unmount } = renderGate();
      expect(screen.getByText('Interview canvas')).toBeTruthy();
      unmount();
    }
  });

  it('mounts the stage for a token-bearing candidate invite', () => {
    window.history.replaceState(
      null,
      '',
      '/interview?room=ABCD&sessionKind=interview#guestToken=t',
    );
    renderGate();
    expect(screen.getByText('Interview canvas')).toBeTruthy();
  });

  it('puts the host board behind the canvas plan gate', () => {
    renderGate();
    expect(screen.getAllByTestId('plan-gate')[0]?.getAttribute('data-feature')).toBe('canvas');
    planGate.locked = true;
    const { unmount } = renderGate();
    expect(screen.getAllByText('Plan wall').length).toBeGreaterThan(0);
    unmount();
  });

  it('lets an invitee into a room even when the canvas is off their plan', () => {
    planGate.locked = true;
    for (const path of [
      '/interview?room=ABCD&sessionKind=interview#guestToken=t',
      '/interview?room=ABCD',
      '/interview#room=ABCD',
    ]) {
      window.history.replaceState(null, '', path);
      const { unmount } = renderGate();
      expect(screen.getByText('Interview canvas')).toBeTruthy();
      expect(screen.getAllByTestId('plan-gate')[0]?.getAttribute('data-bypass')).toBe('true');
      unmount();
    }
  });

  // A host going live writes their own room code into the URL. The gate must
  // keep the same parent element, or React remounts the whole board.
  it('keeps the board mounted when a room code appears in the URL', async () => {
    const { container } = renderGate();
    const before = container.querySelector('[data-testid="plan-gate"][data-feature="canvas"]');
    const { replaceAppUrl } = await import('@/lib/navigation/appRoute');
    act(() => replaceAppUrl('/interview?room=ABCD'));
    expect(container.querySelector('[data-testid="plan-gate"][data-feature="canvas"]')).toBe(
      before,
    );
    expect(screen.getAllByTestId('plan-gate')[0]?.getAttribute('data-bypass')).toBe('true');
  });
});
