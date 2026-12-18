/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  startCheckout: vi.fn(),
  submitCompanyContact: vi.fn(),
}));

const authMock = vi.hoisted(() => ({
  configured: true,
  loading: false,
  isAnonymous: true,
  userId: null as string | null,
  profile: null as Record<string, unknown> | null,
}));

const entitlementsMock = vi.hoisted(() => ({
  planId: 'free',
  effectivePlanId: 'free',
  isAdmin: false,
  me: null as Record<string, unknown> | null,
}));

vi.mock('@linearbits/shared/api/billingApi', () => ({
  startCheckout: apiMocks.startCheckout,
}));

vi.mock('@linearbits/shared/api/companyApi', () => ({
  submitCompanyContact: apiMocks.submitCompanyContact,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authMock,
  useAuth: () => authMock,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => entitlementsMock,
}));

vi.mock('@/hooks/useJobsAccess', () => ({
  useJobsAccess: () => true,
}));

vi.mock('@/shell/auth/AuthButton', () => ({
  AuthButton: () => (
    <button type="button" data-testid="auth-user-menu">
      Account
    </button>
  ),
}));

import CompanySitePage from './CompanySitePage';
import { Contact } from './sections/Contact';

describe('Studio Command Deck Landing Page (/) & session awareness', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/');
    authMock.loading = false;
    authMock.isAnonymous = true;
    authMock.userId = null;
    authMock.profile = null;
    entitlementsMock.planId = 'free';
    entitlementsMock.effectivePlanId = 'free';
    entitlementsMock.isAdmin = false;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('focuses exclusively on the Memory-First technique, all 7 courses + Tech Prep, and interview candidates', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ enabled: false, plans: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await act(async () => {
      render(<CompanySitePage />);
    });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
      'Lock every pattern in memory',
    );

    // 4 real interview pattern tabs in the hero Studio Workbench (zero Jobs/ERP tabs)
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Hash Map',
      'Two Pointers',
      'BFS Queue',
      'Backtracking',
    ]);

    // Interactive Step Trace & Recall check feedback
    fireEvent.click(screen.getByRole('button', { name: '2. Step Trace' }));
    fireEvent.click(screen.getByRole('button', { name: /Step frame/i }));
    expect(screen.getByRole('status').textContent).toContain('Return [0, 1]');

    fireEvent.click(screen.getByRole('button', { name: '3. Recall check' }));
    fireEvent.click(screen.getByRole('button', { name: /^if \(target - x\) in seen:/i }));
    expect(screen.getByRole('status').textContent).toContain('Correct');

    // Switch pattern tab to BFS Queue and test recall feedback
    fireEvent.click(tabs[2]!);
    fireEvent.click(screen.getByRole('button', { name: /for _ in range\(len\(queue\)\):/i }));
    expect(screen.getByRole('status').textContent).toContain('Correct');

    // All 7 courses + Full-Stack Tech Prep present & filterable in the Curriculum Command Table
    for (const track of [
      'Algorithms',
      'Data Structures',
      'System Design',
      'Full-Stack Tech Prep',
      'Python (Micro)',
      'Go (Micro)',
      'Java (Micro)',
      'Calculus & Discrete Math',
    ]) {
      expect(screen.getAllByText(track).length).toBeGreaterThan(0);
    }

    fireEvent.click(screen.getByRole('button', { name: 'Language Fluency' }));
    expect(screen.getByText('Python (Micro)')).toBeTruthy();
    expect(screen.queryByText('Calculus & Discrete Math')).toBeNull();

    // Zero Jobs or Open ERP marketing pitches anywhere on the landing page
    expect(screen.queryByText(/Open Linear ERP/i)).toBeNull();
    expect(screen.queryByText(/Linear Jobs/i)).toBeNull();
  });

  it('hides cold-visitor contact, FAQ & pricing sales pitches for signed-in Pro members', async () => {
    authMock.isAnonymous = false;
    authMock.userId = 'u-pro';
    authMock.profile = { id: 'u-pro', email: 'pro@linearbits.com' };
    entitlementsMock.effectivePlanId = 'pro';

    render(<CompanySitePage />);

    expect(await screen.findByTestId('auth-user-menu')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByText(/Practice free\. Go Pro/i)).toBeNull();
    expect(screen.queryByText(/Send us a note/i)).toBeNull();
    expect(screen.getByText(/LinearBits Pro active/i)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /ERP Workspace/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Jobs Cockpit/i })).toBeNull();
  });

  it('validates contact form email and handles network failure cleanly', async () => {
    const { container } = render(<Contact />);
    const form = container.querySelector('form') as HTMLFormElement;
    (form.querySelector('[name="name"]') as HTMLInputElement).value = 'Ada';
    (form.querySelector('[name="email"]') as HTMLInputElement).value = 'not-an-email';
    (form.querySelector('[name="message"]') as HTMLTextAreaElement).value = 'Hello world';

    await act(async () => {
      fireEvent.submit(form);
    });
    expect(apiMocks.submitCompanyContact).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('valid email');

    (form.querySelector('[name="email"]') as HTMLInputElement).value = 'ada@example.com';
    apiMocks.submitCompanyContact.mockRejectedValueOnce(new Error('offline'));

    await act(async () => {
      fireEvent.submit(form);
    });
    expect(apiMocks.submitCompanyContact).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toContain('Could not reach our servers');
  });

  it('scrolls to #curriculum when clicking Explore curriculum and opens #contact details on deep link', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ enabled: false, plans: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    window.history.replaceState(null, '', '/#contact');

    await act(async () => {
      render(<CompanySitePage />);
    });

    const contactDetails = document.getElementById('contact') as HTMLDetailsElement;
    // Wait a frame for scrollToSectionWhenReady
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    });
    expect(contactDetails.open).toBe(true);

    const curriculumSection = document.getElementById('curriculum')!;
    const scrollSpy = vi.fn();
    curriculumSection.scrollIntoView = scrollSpy;

    fireEvent.click(screen.getByRole('link', { name: 'Explore curriculum' }));
    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });
});
