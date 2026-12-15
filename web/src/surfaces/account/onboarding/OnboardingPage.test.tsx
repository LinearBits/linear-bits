// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FREE_ROOM_HREF, hasWelcomeDockRequest } from './freeRoom';

const nav = { navigateToAppUrl: vi.fn() };
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
  useOptionalWorkspaceNavigation: () => nav,
}));

import { OnboardingPage } from './OnboardingPage';

describe('OnboardingPage (/start)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    nav.navigateToAppUrl.mockReset();
  });

  it.each(['/start', '/start#room', '/start#done', '/start?pattern=bfs#room', '/start?pace=month'])(
    'forwards %s to the free room with the welcome dock asked for',
    (url) => {
      history.replaceState(null, '', url);
      render(<OnboardingPage />);
      expect(hasWelcomeDockRequest()).toBe(true);
      expect(nav.navigateToAppUrl).toHaveBeenCalledTimes(1);
      expect(nav.navigateToAppUrl).toHaveBeenCalledWith(FREE_ROOM_HREF, { replace: true });
      expect(document.body.textContent).toBe('');
    },
  );

  it('forwards the same way under StrictMode', () => {
    history.replaceState(null, '', '/start#room');
    render(
      <StrictMode>
        <OnboardingPage />
      </StrictMode>,
    );
    expect(hasWelcomeDockRequest()).toBe(true);
    for (const call of nav.navigateToAppUrl.mock.calls) {
      expect(call).toEqual([FREE_ROOM_HREF, { replace: true }]);
    }
  });
});
