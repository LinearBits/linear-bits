// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { FREE_ROOM_HREF, hasWelcomeDockRequest, takeWelcomeDockRequest } from './freeRoom';

const nav = {
  navigateToAppUrl: vi.fn(),
  enterCourseMap: vi.fn(),
  enterPlans: vi.fn(),
};
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
  useOptionalWorkspaceNavigation: () => nav,
}));

import { OnboardingPage } from './OnboardingPage';

describe('OnboardingPage (/start)', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    sessionStorage.clear();
    nav.navigateToAppUrl.mockReset();
    nav.enterCourseMap.mockReset();
    nav.enterPlans.mockReset();
  });

  it.each(['/start#room', '/start#done', '/start?pattern=bfs#room'])(
    'forwards deep link %s straight to the free room with the welcome dock asked for',
    (url) => {
      history.replaceState(null, '', url);
      render(
        <RuntimeProvider runtime={runtime}>
          <OnboardingPage />
        </RuntimeProvider>,
      );
      expect(hasWelcomeDockRequest(runtime)).toBe(true);
      expect(nav.navigateToAppUrl).toHaveBeenCalledTimes(1);
      expect(nav.navigateToAppUrl).toHaveBeenCalledWith(FREE_ROOM_HREF, { replace: true });
      expect(document.body.textContent).toBe('');
    },
  );

  it.each([
    ['/start?pattern=two-sum&recallResult=correct', 'correct'],
    ['/start?pattern=two-sum&recallResult=wrong', 'wrong'],
    ['/start?pattern=bfs&recallResult=wrong', 'direct'],
    ['/start?pattern=two-sum&recallResult=invalid', 'direct'],
  ])('restores the welcome dock from %s', (url, expected) => {
    history.replaceState(null, '', url);
    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );
    expect(takeWelcomeDockRequest(runtime)).toBe(expected);
    expect(takeWelcomeDockRequest(runtime)).toBeNull();
  });

  it('forwards deep links the same way under StrictMode', () => {
    history.replaceState(null, '', '/start#room');
    render(
      <StrictMode>
        <RuntimeProvider runtime={runtime}>
          <OnboardingPage />
        </RuntimeProvider>
      </StrictMode>,
    );
    expect(hasWelcomeDockRequest(runtime)).toBe(true);
    for (const call of nav.navigateToAppUrl.mock.calls) {
      expect(call).toEqual([FREE_ROOM_HREF, { replace: true }]);
    }
  });

  it('renders the goal picker on plain /start and routes students to Courses', () => {
    history.replaceState(null, '', '/start');
    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );
    expect(screen.getByRole('heading', { name: 'What are you preparing for?' })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /CS fundamentals/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Courses' }));
    expect(nav.enterCourseMap).toHaveBeenCalledOnce();
  });

  it('routes interview-prep learners to Practice and lets anyone skip straight to Two Sum', () => {
    history.replaceState(null, '', '/start');
    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /2 weeks/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Practice & Company Loops' }));
    expect(nav.enterPlans).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Skip straight to Two Sum' }));
    expect(hasWelcomeDockRequest(runtime)).toBe(true);
    expect(nav.navigateToAppUrl).toHaveBeenCalledWith(FREE_ROOM_HREF, { replace: true });
  });
});
