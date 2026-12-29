// @vitest-environment happy-dom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanDetailStudyTools } from './PlanDetailStudyTools';

const planState = vi.hoisted(() => ({
  activePlan: { id: 'plan-1', title: 'Weekend drill', notes: '' } as {
    id: string;
    title: string;
    notes: string;
  } | null,
  itemIds: ['two-sum'] as readonly string[],
}));

vi.mock('./PlanContext', () => ({
  usePlan: () => ({
    activePlan: planState.activePlan,
    itemIds: planState.itemIds,
  }),
}));

const authState = vi.hoisted(() => ({
  configured: true,
  isAnonymous: false,
  profile: { id: 'user-1' } as { id: string } | null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authState,
}));

vi.mock('@/surfaces/career/interview/practice/MockAssessmentStartButton', () => ({
  MockAssessmentStartButton: ({ compact }: { compact?: boolean }) => (
    <div data-testid="mock-assessment-start" data-compact={compact ? 'true' : 'false'} />
  ),
}));

afterEach(() => {
  planState.activePlan = { id: 'plan-1', title: 'Weekend drill', notes: '' };
  authState.configured = true;
  authState.isAnonymous = false;
  authState.profile = { id: 'user-1' };
  cleanup();
});

describe('PlanDetailStudyTools', () => {
  it('renders a compact timed mock and leaves printing to the header', () => {
    render(<PlanDetailStudyTools />);

    expect(screen.getByRole('heading', { name: 'Study tools', level: 2 })).toBeTruthy();
    expect(screen.queryByText('Paper kit')).toBeNull();
    expect(screen.getByText('Timed mock')).toBeTruthy();
    expect(screen.getByText('70 minutes · Start when ready')).toBeTruthy();
    expect(screen.getByTestId('mock-assessment-start').getAttribute('data-compact')).toBe('true');
  });

  it('renders nothing when no plan is open', () => {
    planState.activePlan = null;
    const { container } = render(<PlanDetailStudyTools />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing for guests', () => {
    authState.isAnonymous = true;
    authState.profile = null;
    const { container } = render(<PlanDetailStudyTools />);
    expect(container.firstChild).toBeNull();
  });
});
