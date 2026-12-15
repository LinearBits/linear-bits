/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import {
  registerCoachHighlights,
  resetCoachHighlightsForTests,
} from '@/store/user-prefs/coachHighlights';

const auth = vi.hoisted(() => ({
  current: {
    loading: false,
    authUnavailable: false,
    isAnonymous: false,
    impersonating: false,
    profile: { id: 'learner-a' },
    userId: 'learner-a',
  },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));

import { BriefGuidedToggle } from './BriefGuidedToggle';
import { BriefStatements } from './ProblemBriefBody';

const item = {
  id: 'coach-highlight-auth-demo',
  kind: 'problem',
  title: 'Sorted target',
  summary: 'Find a target in a sorted array using two pointers.',
  tags: [],
  contentVersion: 'brief-v1',
} as unknown as Item;
const points = [
  { kind: 'description' as const, label: 'Description', text: 'Find a target in a sorted array.' },
];

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetCoachHighlightsForTests();
  auth.current = {
    loading: false,
    authUnavailable: false,
    isAnonymous: false,
    impersonating: false,
    profile: { id: 'learner-a' },
    userId: 'learner-a',
  };
});

describe('Coach highlight identity guard', () => {
  it('hides saved marks while auth is unverified or impersonated', () => {
    registerCoachHighlights({
      accountId: 'learner-a',
      item,
      historyId: 'saved-answer',
      text: 'Use the sorted array.',
    });
    const view = render(
      <>
        <BriefGuidedToggle itemId={item.id} item={item} />
        <BriefStatements itemId={item.id} item={item} points={points} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show Coach highlights' }));
    const visibleMarks = () =>
      view.container.querySelector(
        'mark.brief-coach-highlight, .brief-guided-word--coach-highlight',
      );
    expect(visibleMarks()).not.toBeNull();

    auth.current = { ...auth.current, authUnavailable: true };
    act(() =>
      view.rerender(
        <>
          <BriefGuidedToggle itemId={item.id} item={item} />
          <BriefStatements itemId={item.id} item={item} points={points} />
        </>,
      ),
    );
    expect(screen.queryByRole('button', { name: 'Hide Coach highlights' })).toBeNull();
    expect(visibleMarks()).toBeNull();

    auth.current = { ...auth.current, authUnavailable: false, impersonating: true };
    view.rerender(
      <>
        <BriefGuidedToggle itemId={item.id} item={item} />
        <BriefStatements itemId={item.id} item={item} points={points} />
      </>,
    );
    expect(screen.queryByRole('button', { name: 'Hide Coach highlights' })).toBeNull();
    expect(visibleMarks()).toBeNull();
  });
});
