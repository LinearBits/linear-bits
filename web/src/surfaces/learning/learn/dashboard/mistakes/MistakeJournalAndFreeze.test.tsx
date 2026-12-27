/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeDayStreak, dayKey } from '@/store/persistence/activity';

const apiMocks = vi.hoisted(() => ({
  listMistakeJournal: vi.fn(),
  createMistakeJournalEntry: vi.fn(),
  updateMistakeJournalEntry: vi.fn(),
  deleteMistakeJournalEntry: vi.fn(),
  getStreakFreezes: vi.fn(),
  activateStreakFreeze: vi.fn(),
}));

const billingMocks = vi.hoisted(() => ({
  getBillingValueSummary: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  loading: false,
  configured: true,
  isAnonymous: false,
  profile: { id: 'user-1' } as { id: string } | null,
  identityEpoch: 1,
}));

vi.mock('@/platform/api/learningMistakeApi', () => apiMocks);
vi.mock('@/platform/api/billingValueApi', () => billingMocks);
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authState,
}));

import {
  SpacedMistakeJournalSection,
  synthesizeMistakePostmortem,
} from './SpacedMistakeJournalSection';
import { StreakFreezeShieldCard } from './StreakFreezeShieldCard';
import { BillingValueRoiCard } from '@/surfaces/commerce/billing/cards/BillingValueRoiCard';

describe('Mistake Journal (#13), Streak Freeze (#14), and Billing ROI (#19)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.profile = { id: 'user-1' };
    authState.identityEpoch = 1;
  });
  afterEach(cleanup);

  it('#13 lists, logs, and advances spaced mistake journal entries', async () => {
    apiMocks.listMistakeJournal.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        dueCount: 1,
        entries: [
          {
            id: 'm1',
            sourceKind: 'problem',
            itemId: 'prep-design-lru-cache',
            title: 'LRU Cache eviction edge case',
            topic: 'Design',
            rootCause: 'edge_case',
            promptExcerpt: 'Capacity = 1 update failed',
            takeaway: 'Move touched node before checking cap',
            confidence: 2,
            nextReviewAt: new Date(Date.now() - 3600_000).toISOString(),
            reviewCount: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      },
    });
    apiMocks.updateMistakeJournalEntry.mockResolvedValue({ ok: true, status: 200, data: {} });

    render(<SpacedMistakeJournalSection onOpenProblem={vi.fn()} />);
    expect(await screen.findByText('LRU Cache eviction edge case')).toBeTruthy();
    expect(screen.getByText('Due for review')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Reviewed/i }));
    await waitFor(() =>
      expect(apiMocks.updateMistakeJournalEntry).toHaveBeenCalledWith('m1', {
        advanceReview: true,
        confidence: 3,
      }),
    );
  });

  it('#13 prevents duplicate row review mutations while in flight and surfaces mutation errors', async () => {
    let finishUpdate!: (res: { ok: boolean; status: number; error?: string }) => void;
    apiMocks.listMistakeJournal.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        dueCount: 1,
        entries: [
          {
            id: 'm1',
            sourceKind: 'problem',
            itemId: 'two-sum',
            title: 'Hash map edge case',
            topic: 'Arrays',
            rootCause: 'edge_case',
            promptExcerpt: '',
            takeaway: 'Check complement before inserting',
            confidence: 2,
            nextReviewAt: new Date(Date.now() - 3600_000).toISOString(),
            reviewCount: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      },
    });
    apiMocks.updateMistakeJournalEntry.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpdate = resolve;
        }),
    );

    render(<SpacedMistakeJournalSection />);
    await screen.findByText('Hash map edge case');
    const reviewBtn = screen.getByRole('button', { name: /Reviewed/i }) as HTMLButtonElement;
    fireEvent.click(reviewBtn);
    fireEvent.click(reviewBtn);
    expect(reviewBtn.disabled).toBe(true);
    expect(apiMocks.updateMistakeJournalEntry).toHaveBeenCalledTimes(1);

    finishUpdate({ ok: false, status: 500, error: 'Database busy' });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Database busy'));
    expect(reviewBtn.disabled).toBe(false);
  });

  it('#13 offers Try again for a failed load, not for a failed save', async () => {
    apiMocks.listMistakeJournal
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'Journal is down' })
      .mockResolvedValue({ ok: true, status: 200, data: { dueCount: 0, entries: [] } });
    apiMocks.createMistakeJournalEntry.mockResolvedValue({
      ok: false,
      status: 500,
      error: 'Save failed',
    });
    render(<SpacedMistakeJournalSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /Log mistake/i }));
    fireEvent.click(screen.getByTestId('mistake-ai-synthesize-btn'));
    const form = screen.getByTestId('mistake-ai-synthesize-btn').closest('form')!;
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Save failed'));
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('#14 computeDayStreak bridges freeze days without counting freeze days as active study days', () => {
    const now = new Date(2026, 6, 9);
    const ago = (n: number) => dayKey(new Date(now.getTime() - n * 86_400_000));
    const days = { [ago(0)]: 2, [ago(2)]: 1, [ago(3)]: 1 }; // gap on ago(1)
    expect(computeDayStreak(days, now)).toBe(1);
    expect(computeDayStreak(days, now, [ago(1)])).toBe(3);
  });

  it('#19 BillingValueRoiCard displays real metrics and break-even month math', async () => {
    billingMocks.getBillingValueSummary.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        planId: 'free',
        metrics: {
          trackedApplications: 14,
          interviewingCount: 3,
          offersCount: 0,
          resumesCount: 2,
          solvedProblems: 31,
          masteredProblems: 12,
          dueReviews: 7,
          bestStreakDays: 18,
          activeDays30: 21,
          mistakeJournalCount: 4,
        },
        pricing: {
          currency: 'usd',
          monthlyCents: 1700,
          annualCents: 10800,
          annualSavingsCents: 9600,
          savingsPct: 47,
          breakEvenMonths: 7,
        },
        highlights: ['31 coding & design problems solved (12 mastered)'],
      },
    });

    render(<BillingValueRoiCard signedIn />);
    expect(await screen.findByText(/Annual saves 47% \(breaks even month 7\)/)).toBeTruthy();
    expect(screen.getByText('31')).toBeTruthy();
    expect(screen.getByText('14')).toBeTruthy();

    fireEvent.click(screen.getByTestId('verified-portfolio-preview-toggle'));
    expect(screen.getByTestId('verified-portfolio-preview-card').textContent).toContain(
      '31 solved · 12 mastered',
    );
  });

  it('#13b synthesizes root cause, invariant takeaway, and FSRS review interval in one click', async () => {
    apiMocks.listMistakeJournal.mockResolvedValue({
      ok: true,
      status: 200,
      data: { dueCount: 0, entries: [] },
    });

    const complexityResult = synthesizeMistakePostmortem({
      title: 'Subarray sum TLE on 10^5 elements',
      symptom: 'O(N^2) nested loop timeout',
    });
    expect(complexityResult.rootCause).toBe('complexity');
    expect(complexityResult.topic).toBe('Sliding Window & Pointers');
    expect(complexityResult.takeaway).toContain('Invariant Rule:');

    render(<SpacedMistakeJournalSection />);
    fireEvent.click(await screen.findByRole('button', { name: /Log mistake/i }));
    fireEvent.click(screen.getByTestId('mistake-ai-synthesize-btn'));

    const status = screen.getByTestId('mistake-synthesis-status').textContent ?? '';
    expect(status).toContain('Synthesized Edge case postmortem');
    expect(status).toContain('Pro includes 20 AI Coach replies a day');
    expect(status).not.toMatch(/20 daily/);
  });

  it('#14b renders StreakFreezeShieldCard and activates a monthly streak shield', async () => {
    apiMocks.getStreakFreezes.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        freezes: ['2026-11-18'],
        monthlyAllowance: 4,
        usedThisMonth: 1,
        tokensAvailable: 3,
        streak: 6,
        streakWithFreezes: 7,
        bestStreakWithFreezes: 12,
      },
    });
    apiMocks.activateStreakFreeze.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        freezes: ['2026-11-20', '2026-11-18'],
        monthlyAllowance: 4,
        usedThisMonth: 2,
        tokensAvailable: 2,
        streak: 7,
        streakWithFreezes: 8,
        bestStreakWithFreezes: 12,
      },
    });

    render(<StreakFreezeShieldCard />);
    expect(await screen.findByText('3/4 left this month')).toBeTruthy();
    fireEvent.click(screen.getByTestId('activate-streak-shield-btn'));
    await waitFor(() => expect(apiMocks.activateStreakFreeze).toHaveBeenCalled());
    expect(await screen.findByText('2/4 left this month')).toBeTruthy();
    expect(screen.getByTestId('streak-shield-status').textContent).toContain(
      'Streak shield applied',
    );
  });

  it('#14c will not offer a shield for a day that was already studied', async () => {
    const day = (ago: number) => {
      const date = new Date();
      date.setDate(date.getDate() - ago);
      return dayKey(date);
    };
    apiMocks.getStreakFreezes.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        freezes: [],
        monthlyAllowance: 1,
        usedThisMonth: 0,
        tokensAvailable: 1,
        streak: 1,
        streakWithFreezes: 1,
        bestStreakWithFreezes: 1,
        studiedDates: [day(1)],
      },
    });

    render(<StreakFreezeShieldCard />);
    const button = (await screen.findByTestId('activate-streak-shield-btn')) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByTestId('streak-shield-studied').textContent).toContain(
      'You studied yesterday',
    );

    fireEvent.change(screen.getByLabelText(/Freeze date/), { target: { value: day(3) } });
    expect(button.disabled).toBe(false);
    expect(screen.queryByTestId('streak-shield-studied')).toBeNull();
    expect(apiMocks.activateStreakFreeze).not.toHaveBeenCalled();
  });

  it('#13c keeps the newest filter when an older list response lands last', async () => {
    const entry = (id: string, title: string) => ({
      id,
      sourceKind: 'problem',
      itemId: 'two-sum',
      title,
      topic: 'Arrays',
      rootCause: 'edge_case',
      promptExcerpt: '',
      takeaway: '',
      confidence: 2,
      nextReviewAt: new Date(Date.now() + 86_400_000).toISOString(),
      reviewCount: 0,
      createdAt: '',
      updatedAt: '',
    });
    const list = (title: string) => ({
      ok: true,
      status: 200,
      data: { dueCount: 0, entries: [entry(title, title)] },
    });
    let resolveResolved: (value: ReturnType<typeof list>) => void = () => {};
    apiMocks.listMistakeJournal
      .mockResolvedValueOnce(list('Open mistake'))
      .mockReturnValueOnce(new Promise((resolve) => (resolveResolved = resolve)))
      .mockResolvedValueOnce(list('Open mistake again'));

    render(<SpacedMistakeJournalSection />);
    expect(await screen.findByText('Open mistake')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show resolved' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide resolved' }));
    expect(await screen.findByText('Open mistake again')).toBeTruthy();

    resolveResolved(list('Resolved mistake'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText('Resolved mistake')).toBeNull();
    expect(screen.getByText('Open mistake again')).toBeTruthy();
  });

  it('#14c discards previous account data immediately when switching accounts', async () => {
    apiMocks.listMistakeJournal
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          dueCount: 1,
          entries: [
            {
              id: 'm-user1',
              sourceKind: 'problem',
              itemId: 'two-sum',
              title: 'User 1 secret mistake',
              topic: 'Arrays',
              rootCause: 'edge_case',
              promptExcerpt: '',
              takeaway: 'Guard empty',
              confidence: 2,
              nextReviewAt: new Date(Date.now() - 1000).toISOString(),
              reviewCount: 0,
              createdAt: '',
              updatedAt: '',
            },
          ],
        },
      })
      .mockReturnValueOnce(new Promise(() => {}));

    const { rerender } = render(<SpacedMistakeJournalSection />);
    expect(await screen.findByText('User 1 secret mistake')).toBeTruthy();

    authState.profile = { id: 'user-2' };
    authState.identityEpoch = 2;
    rerender(<SpacedMistakeJournalSection />);
    expect(screen.queryByText('User 1 secret mistake')).toBeNull();
  });
});
