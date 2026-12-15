// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { schedulableSrsCards } from '@/store/study';
import { roomLights } from './city/learnCityDistricts';
import { reviewForecast } from './progressSignals';

vi.mock('./MemorizationUpsell', () => ({
  MemorizationUpsell: () => <div data-testid="memorization-upsell" />,
}));

const { DashboardReviewsWidget } = await import('./DashboardReviewsWidget');

// A real catalog id: the forecast only counts cards a learner can be sent to,
// so a fictional id would report nothing due.
const OVERDUE_ID = 'two-sum-sorted';
const card = (problemId: string, due = Date.now() - 1000) => ({
  problemId,
  due,
  intervalDays: 1,
  reps: 2,
});

/** Mirrors the useDashboardAggregates seam: null in BOTH non-entitled states. */
function dueFor(cards: Record<string, ReturnType<typeof card>>) {
  const scheduled = schedulableSrsCards(cards, staticCatalog);
  const now = new Date();
  return {
    cardCount: Object.keys(scheduled).length,
    forecast: reviewForecast(scheduled, now),
    lights: roomLights(scheduled, now).slice(0, 48),
  };
}

const ENTITLED = { resolved: true, allowed: true };

describe('DashboardReviewsWidget', () => {
  beforeEach(() => {
    setLiveCatalog(staticCatalog, 'static');
  });

  it('shows the due count, the room strip and its caption when entitled', () => {
    render(
      <DashboardReviewsWidget
        due={dueFor({ [OVERDUE_ID]: card(OVERDUE_ID) })}
        dueCount={1}
        memorization={ENTITLED}
      />,
    );

    expect(screen.getByRole('heading', { name: /Reviews/ })).toBeTruthy();
    expect(screen.getByText('due now')).toBeTruthy();
    expect(screen.getByText('Each square is a memory room — dark means due now.')).toBeTruthy();
    expect(screen.queryByTestId('memorization-upsell')).toBeNull();
  });

  it('leaves a card whose item left the catalog out of the forecast', () => {
    // Review history for a retired problem is kept, but it must never be
    // scheduled: an alert nobody can act on never clears.
    render(
      <DashboardReviewsWidget
        due={dueFor({ retired: card('a-problem-that-was-retired') })}
        dueCount={0}
        memorization={ENTITLED}
      />,
    );
    expect(
      screen.getByText('No reviews yet — solving problems builds your review deck.'),
    ).toBeTruthy();
    expect(screen.queryByText('due now')).toBeNull();
  });

  it('teaches instead of instrumenting when the review deck is empty', () => {
    render(<DashboardReviewsWidget due={dueFor({})} dueCount={0} memorization={ENTITLED} />);
    expect(
      screen.getByText('No reviews yet — solving problems builds your review deck.'),
    ).toBeTruthy();
    expect(screen.queryByText('due now')).toBeNull();
  });

  it('says nothing is due when the deck exists but is fully lit', () => {
    render(
      <DashboardReviewsWidget
        due={dueFor({ [OVERDUE_ID]: card(OVERDUE_ID, Date.now() + 3 * 86_400_000) })}
        dueCount={0}
        memorization={ENTITLED}
      />,
    );
    expect(screen.getByText(/Nothing due today\./)).toBeTruthy();
    expect(screen.queryByText('due now')).toBeNull();
  });

  it('replaces the module with the upsell when locked and resolved', () => {
    render(
      <DashboardReviewsWidget
        due={null}
        dueCount={0}
        memorization={{ resolved: true, allowed: false }}
      />,
    );
    // No heading at all: a locked account is not shown a titled empty box.
    expect(screen.queryByRole('heading', { name: /Reviews/ })).toBeNull();
    expect(screen.getByTestId('memorization-upsell')).toBeTruthy();
  });

  it('stays completely quiet while the entitlement is unresolved', () => {
    const { container } = render(
      <DashboardReviewsWidget
        due={null}
        dueCount={0}
        memorization={{ resolved: false, allowed: false }}
      />,
    );
    // Not even a lock flash for a subscriber on a cold load.
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('memorization-upsell')).toBeNull();
  });
});
