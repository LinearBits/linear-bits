/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => ({
  loading: false,
  isAnonymous: true,
  profile: null as Record<string, unknown> | null,
  userId: null as string | null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authMock,
  useAuth: () => authMock,
}));

vi.mock('@/surfaces/marketing/home/LandingPage', () => ({
  default: () => <div data-testid="landing-page">Learn Landing Page</div>,
  LandingPage: () => <div data-testid="landing-page">Learn Landing Page</div>,
}));

vi.mock('@/surfaces/marketing/company-site/CompanySitePage', () => ({
  default: () => <div data-testid="company-site">Company Landing</div>,
}));

import { ROUTES } from './routes';

describe('Root HomeRoute dispatch', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    authMock.loading = false;
    authMock.isAnonymous = true;
    authMock.profile = null;
    authMock.userId = null;
  });

  afterEach(cleanup);

  it('shows the company landing on / for signed-out guests', async () => {
    const Home = ROUTES.home.Component;
    render(<Home />);
    expect(await screen.findByTestId('company-site')).toBeTruthy();
  });

  it('shows the Tech Prep landing directly on / for signed-in users as well', async () => {
    authMock.isAnonymous = false;
    authMock.userId = 'u-1';
    authMock.profile = { id: 'u-1', email: 'member@linearbits.com' };

    const Home = ROUTES.home.Component;
    render(<Home />);
    expect(await screen.findByTestId('company-site')).toBeTruthy();
  });

  it('preserves Learn LandingPage on /home without breaking links', async () => {
    window.history.replaceState(null, '', '/home');
    authMock.isAnonymous = false;
    authMock.userId = 'u-1';
    authMock.profile = { id: 'u-1', email: 'member@linearbits.com' };

    const Home = ROUTES.home.Component;
    render(<Home />);
    expect(await screen.findByTestId('landing-page')).toBeTruthy();
  });

  it('re-evaluates ?poker= query updates pushed onto / without changing pathname', async () => {
    const replaceSpy = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
    const Home = ROUTES.home.Component;
    render(<Home />);
    expect(await screen.findByTestId('company-site')).toBeTruthy();

    act(() => {
      window.history.pushState(null, '', '/?poker=ABCD');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await waitFor(() => {
      expect(replaceSpy).toHaveBeenCalledWith(expect.stringContaining('poker=ABCD'));
    });
    replaceSpy.mockRestore();
  });
});
