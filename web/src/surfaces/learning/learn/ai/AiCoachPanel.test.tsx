/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Item } from '@/content';
import { AiCoachPanel } from './AiCoachPanel';

const state = vi.hoisted(() => ({
  profile: null as { admin_role?: string; is_admin?: boolean; email?: string } | null,
  flags: { ai_coach: true, ai_coach_customers: false },
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: keyof typeof state.flags) => state.flags[key],
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: state.profile }),
}));

vi.mock('./AiCoachPanel.live', () => ({
  AiCoachPanelLive: () => <div>AI Coach</div>,
}));

const item: Item = {
  id: 'two-sum',
  kind: 'problem',
  pluginId: 'two-sum',
  title: 'Two Sum',
  tags: ['array'],
  status: 'todo',
  prereqs: [],
  courseId: 'arrays',
  topicId: 'searching',
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: ['hash-map'],
  learningObjectives: ['Maintain a map of values already seen.'],
  contentVersion: '1',
};

describe('AiCoachPanel', () => {
  beforeEach(() => {
    state.profile = null;
    state.flags.ai_coach = true;
    state.flags.ai_coach_customers = false;
  });

  it('hides the coach from customers during admin testing', () => {
    const { container } = render(<AiCoachPanel item={item} context="lesson" />);
    expect(container.firstChild).toBeNull();
  });

  it.each(['owner', 'admin'])('shows the coach to %s while customer access is off', (role) => {
    state.profile =
      role === 'owner' ? { admin_role: role, email: 'admin@linearbits.com' } : { admin_role: role };
    render(<AiCoachPanel item={item} context="lesson" />);
    expect(screen.getByText('AI Coach')).toBeTruthy();
  });

  it('shows the coach to customers after an admin enables customer access', () => {
    state.flags.ai_coach_customers = true;
    render(<AiCoachPanel item={item} context="lesson" />);
    expect(screen.getByText('AI Coach')).toBeTruthy();
  });

  it('keeps the master switch effective for admins', () => {
    state.profile = { admin_role: 'admin' };
    state.flags.ai_coach = false;
    state.flags.ai_coach_customers = true;
    const { container } = render(<AiCoachPanel item={item} context="lesson" />);
    expect(container.firstChild).toBeNull();
  });

  it.each(['support', 'editor'])('does not grant %s early access', (role) => {
    state.profile = { admin_role: role };
    const { container } = render(<AiCoachPanel item={item} context="lesson" />);
    expect(container.firstChild).toBeNull();
  });
});
