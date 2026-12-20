// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { queryClient } from '@/platform/api/query/queryClient';
import { CompanyFrequencyMeter } from './CompanyFrequencyMeter';

const fetchCompanyFrequency = vi.hoisted(() => vi.fn());
const gate = vi.hoisted(() => ({ allowed: false, resolved: true }));

vi.mock('@/platform/api/companyFrequencyApi', () => ({ fetchCompanyFrequency }));
vi.mock(
  '@/content/companyInterviewData',
  () => import('@/content/companyInterviewData.testSupport'),
);
vi.mock('../../premium/premiumFeatures', () => ({
  COMPANY_LOOPS: 'company_loops',
  usePremiumFeature: () => gate,
}));

const payload = {
  available: true,
  maxCompanies: 14,
  aliases: {},
  items: {
    'two-sum-sorted': {
      companyCount: 1,
      score: 42,
      tier: 'low',
      reportCount: 1,
      latestReportedAt: '2025-11-07',
      recency: 'recent',
      reports: [],
    },
  },
};

beforeEach(() => {
  queryClient.clear();
  publishAccountSession({ id: 'user-a', anonymous: false });
  fetchCompanyFrequency.mockReset();
});
afterEach(() => {
  cleanup();
  resetAccountSessionForTests();
});

describe('CompanyFrequencyMeter', () => {
  it('shows breadth and never asks for scores without Pro', () => {
    gate.allowed = false;
    render(<CompanyFrequencyMeter problem="two-sum-sorted" />);
    expect(screen.getByTestId('company-frequency-meter').textContent).toBe('1');
    expect(fetchCompanyFrequency).not.toHaveBeenCalled();
  });

  it('shows the exact score to Pro, and breadth until it arrives', async () => {
    gate.allowed = true;
    fetchCompanyFrequency.mockResolvedValue({ ok: true, status: 200, data: payload });
    render(<CompanyFrequencyMeter problem="two-sum-sorted" />);
    expect(screen.getByTestId('company-frequency-meter').textContent).toBe('1');
    await waitFor(() =>
      expect(screen.getByTestId('company-frequency-meter').textContent).toBe('42%'),
    );
  });

  it('falls back to breadth where the dataset is not installed', async () => {
    gate.allowed = true;
    fetchCompanyFrequency.mockResolvedValue({
      ok: true,
      status: 200,
      data: { available: false, maxCompanies: 0, aliases: {}, items: {} },
    });
    render(<CompanyFrequencyMeter problem="two-sum-sorted" />);
    await waitFor(() => expect(fetchCompanyFrequency).toHaveBeenCalled());
    expect(screen.getByTestId('company-frequency-meter').textContent).toBe('1');
  });
});
