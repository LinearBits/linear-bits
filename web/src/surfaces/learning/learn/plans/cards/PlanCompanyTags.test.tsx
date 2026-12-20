// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PlanCompanyTags } from './PlanCompanyTags';

vi.mock('@/content/companyInterviews', () => ({
  getProblemCompanyEvidence: (id: string) =>
    (
      ({
        first: [{ company: { id: 'google' } }, { company: { id: 'amazon' } }],
        second: [{ company: { id: 'amazon' } }],
      }) as Record<string, { company: { id: string } }[]>
    )[id] ?? [],
}));

vi.mock('@/surfaces/learning/learn/problems/company-tags', () => ({
  CompanyInterviewTags: ({ companyIds }: { companyIds: string[] }) => (
    <span data-testid="company-ids">{companyIds.join(',')}</span>
  ),
}));

describe('PlanCompanyTags', () => {
  it('ranks unique company associations across all plan problems without double-counting duplicate items', () => {
    render(<PlanCompanyTags itemIds={['first', 'second', 'first', 'unknown']} />);
    expect(screen.getByTestId('company-ids').textContent).toBe('amazon,google');
  });

  it('leaves plans without evidence untagged', () => {
    const { container } = render(<PlanCompanyTags itemIds={['unknown']} />);
    expect(container.textContent).toBe('');
  });

  it('keeps the practiced company visible without inventing unsupported associations', () => {
    const { rerender } = render(
      <PlanCompanyTags itemIds={['first', 'second']} preferredCompanyId="google" />,
    );
    expect(screen.getByTestId('company-ids').textContent).toBe('google,amazon');
    rerender(<PlanCompanyTags itemIds={['first', 'second']} preferredCompanyId="meta" />);
    expect(screen.getByTestId('company-ids').textContent).toBe('amazon,google');
  });
});
