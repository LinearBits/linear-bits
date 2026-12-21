/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  gradeTopicCard,
  type TopicReviewCards,
} from '@/surfaces/learning/learn/tech/prep/topicReviewCards';

const flags = vi.hoisted(() => ({ tech: true }));
const reviews = vi.hoisted(() => ({ value: { cards: {}, settled: true } as object }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => flags.tech }));
vi.mock('@/surfaces/learning/learn/tech/prep/useTopicReviews', () => ({
  useTopicReviews: () => reviews.value,
}));

import { DashboardTopicReviewsWidget } from './DashboardTopicReviewsWidget';

function cards(...dueInMs: number[]): TopicReviewCards {
  return Object.fromEntries(
    dueInMs.map((wait, index) => {
      const id = `q${index}`;
      const card = gradeTopicCard({ id, skillId: `topic-${index}` }, undefined, 3);
      return [id, { ...card, due: Date.now() + wait }];
    }),
  );
}

beforeEach(() => {
  flags.tech = true;
  reviews.value = { cards: {}, settled: true };
});
afterEach(cleanup);

describe('DashboardTopicReviewsWidget', () => {
  it('counts what is due and opens the review', () => {
    reviews.value = { cards: cards(-1000, -2000, 86_400_000), settled: true };
    const onNavigate = vi.fn();
    render(<DashboardTopicReviewsWidget onNavigate={onNavigate} />);
    expect(screen.getByText('questions due in 2 topics')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(onNavigate).toHaveBeenCalledWith('/learn/tech?mode=prep&run=due');
  });

  it('says when the next question returns, and invites a first session', () => {
    reviews.value = { cards: cards(3 * 86_400_000), settled: true };
    const onNavigate = vi.fn();
    const { rerender } = render(<DashboardTopicReviewsWidget onNavigate={onNavigate} />);
    expect(screen.getByText('Nothing due. Next question in 3 days.')).toBeTruthy();
    reviews.value = { cards: {}, settled: true };
    rerender(<DashboardTopicReviewsWidget onNavigate={onNavigate} />);
    expect(screen.getByText(/^React, SQL, system design and more/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    expect(onNavigate).toHaveBeenCalledWith('/learn/tech?mode=prep');
  });

  it('stays out until the schedule is read, and when the encyclopedia is off', () => {
    reviews.value = { cards: {}, settled: false };
    const { container, rerender } = render(<DashboardTopicReviewsWidget onNavigate={() => {}} />);
    expect(container.firstChild).toBeNull();
    flags.tech = false;
    reviews.value = { cards: cards(-1), settled: true };
    rerender(<DashboardTopicReviewsWidget onNavigate={() => {}} />);
    expect(container.firstChild).toBeNull();
  });
});
