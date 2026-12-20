/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Item } from '@/content';
import { PremiumUpgradeContext } from '@/store/billing/premiumUpgradeContext';
import type { LearningAiResult } from '@/platform/api/learningAi';

const mocks = vi.hoisted(() => ({
  available: true,
  quota: { loading: false, errored: false, aiAllowed: true, refresh: vi.fn() } as {
    loading: boolean;
    errored: boolean;
    aiAllowed: boolean;
    aiSpent?: { resetsAt: Date | null };
    refresh: ReturnType<typeof vi.fn>;
  },
  request: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => mocks.available,
}));
vi.mock('@/surfaces/learning/learn/premium/useRunQuota', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/useRunQuota')>()),
  useRunQuota: () => mocks.quota,
}));
vi.mock('@/platform/api/learningAi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/learningAi')>()),
  requestLearningAi: mocks.request,
}));

import { AiSolutionReview } from './AiSolutionReview';

const item = {
  id: 'prep-arrays-two-sum',
  title: 'Two Sum',
  learningObjectives: ['Use a complement map.'],
  skillIds: ['hash-map'],
} as unknown as Item;

function reply(text: string, overrides: Partial<LearningAiResult> = {}): LearningAiResult {
  return {
    contractVersion: 1,
    requestId: 'r',
    mode: 'solution_review',
    text,
    citations: [],
    fallback: false,
    policyVersion: 'v',
    canPublish: false,
    canCertifyMastery: false,
    canGradeHighStakes: false,
    quotaRemaining: 3,
    audit: { policyVersion: 'v', provider: 'test', requestedAt: '2026-11-21T00:00:00Z' },
    ...overrides,
  } as LearningAiResult;
}

function renderReview(open = vi.fn()) {
  render(
    <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
      <AiSolutionReview item={item} code="class Solution {}" language="java" />
    </PremiumUpgradeContext.Provider>,
  );
  return open;
}

describe('AiSolutionReview', () => {
  beforeEach(() => {
    mocks.available = true;
    mocks.quota = { loading: false, errored: false, aiAllowed: true, refresh: vi.fn() };
    mocks.request.mockReset();
  });

  it('sends the graded source as a solution review and renders inline code', async () => {
    mocks.request.mockResolvedValue(
      reply('- **Empty input**: misses `nums.length < 2`.\nRuns in O(n) time.'),
    );
    renderReview();
    fireEvent.click(screen.getByRole('button', { name: /interviewer review/i }));
    await waitFor(() => expect(screen.getByTestId('ai-solution-review-text')).toBeTruthy());
    const [request] = mocks.request.mock.calls[0]!;
    expect(request).toMatchObject({
      mode: 'solution_review',
      itemId: 'prep-arrays-two-sum',
      optIn: true,
      code: 'class Solution {}',
      language: 'java',
    });
    expect(screen.getByText('nums.length < 2').tagName).toBe('CODE');
    expect(screen.getByText('Empty input').tagName).toBe('STRONG');
    expect(mocks.quota.refresh).toHaveBeenCalled();
  });

  it('opens the Pro prompt instead of calling the AI when the plan has no AI replies', () => {
    mocks.quota = { ...mocks.quota, aiAllowed: false };
    const open = renderReview();
    const button = screen.getByRole('button', { name: /interviewer review \(locked\)/i });
    fireEvent.click(button);
    expect(mocks.request).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'run-solution-review', planId: 'pro' }),
    );
  });

  it('tells a member who used up their replies when they refill, without a Pro prompt', () => {
    mocks.quota = {
      ...mocks.quota,
      aiAllowed: false,
      aiSpent: { resetsAt: new Date(Date.now() + 3 * 3_600_000) },
    };
    const open = renderReview();
    const button = screen.getByRole('button', { name: 'Interviewer review' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByText(/No AI replies left right now; they refill in 3 hours/)).toBeTruthy();
  });

  it('says no replies are left instead of showing a canned fallback', async () => {
    mocks.request.mockResolvedValue(
      reply('limit', { fallback: true, fallbackReason: 'quota_exceeded' }),
    );
    renderReview();
    fireEvent.click(screen.getByRole('button', { name: /interviewer review/i }));
    await waitFor(() => expect(screen.getByText(/No AI replies are left/i)).toBeTruthy());
  });

  it('renders nothing while the AI coach is not released to this viewer', () => {
    mocks.available = false;
    renderReview();
    expect(screen.queryByTestId('ai-solution-review')).toBeNull();
  });

  it('asks for a fresh read on "Review again"', async () => {
    mocks.request.mockResolvedValue(reply('Sound approach.'));
    renderReview();
    fireEvent.click(screen.getByRole('button', { name: /interviewer review/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /review again/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /review again/i }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledTimes(2));
    expect(mocks.request.mock.calls[0]![0]).not.toHaveProperty('forceRefresh');
    expect(mocks.request.mock.calls[1]![0]).toMatchObject({ forceRefresh: true });
  });

  it('says a too-long solution cannot be reviewed instead of cutting it', () => {
    render(
      <PremiumUpgradeContext.Provider value={{ open: vi.fn(), close: vi.fn() }}>
        <AiSolutionReview item={item} code={'x'.repeat(6000)} language="java" />
      </PremiumUpgradeContext.Provider>,
    );
    expect(screen.getByText(/longer than a review reads/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: /interviewer review/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('offers Pro to a locked learner even when the solution is long', () => {
    mocks.quota = { ...mocks.quota, aiAllowed: false };
    const open = vi.fn();
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <AiSolutionReview item={item} code={'x'.repeat(6000)} language="java" />
      </PremiumUpgradeContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /interviewer review \(locked\)/i }));
    expect(open).toHaveBeenCalled();
  });
});
