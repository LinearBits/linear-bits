/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
    <button tabIndex={0} type="button" data-testid="auth-user-menu">
      Account
    </button>
  ),
}));

import { LandingShell } from './LandingShell';

describe('LandingShell session & 3-level behavior', () => {
  beforeEach(() => {
    authMock.loading = false;
    authMock.isAnonymous = true;
    authMock.userId = null;
    authMock.profile = null;
    entitlementsMock.planId = 'free';
    entitlementsMock.effectivePlanId = 'free';
    entitlementsMock.isAdmin = false;
  });

  afterEach(cleanup);

  it('shows Sign in and guest CTA when signed out', () => {
    render(
      <LandingShell level={1} pillar="platform">
        {(viewer) => <p data-testid="state">{viewer.signedIn ? 'in' : 'out'}</p>}
      </LandingShell>,
    );
    expect(screen.getByTestId('state').textContent).toBe('out');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Start learning free/i })).toBeTruthy();
    const github = screen.getByRole('link', { name: /LinearBits on GitHub/i });
    expect(github.getAttribute('href')).toBe('https://github.com/LinearBits/linear-bits');
    expect(github.getAttribute('target')).toBe('_blank');
    const header = within(screen.getByRole('banner'));
    expect(header.queryByRole('link', { name: 'Technique' })).toBeNull();
    expect(header.queryByRole('link', { name: 'Pricing' })).toBeNull();
    const footer = within(screen.getByRole('contentinfo'));
    expect(footer.getByRole('link', { name: 'Company' }).getAttribute('href')).toBe('/company');
    expect(screen.queryByTestId('auth-user-menu')).toBeNull();
  });

  it.each([
    ['platform', 'Learn', '/company'],
    ['learn', 'Learn', '/'],
    ['jobs', 'Job', '/jobs/overview'],
    ['erp', 'ERP', '/erp/site'],
  ] as const)('offers the other product modes from the %s logo', async (pillar, title, path) => {
    window.history.replaceState(null, '', path);
    const navigate = vi.fn();
    render(
      <LandingShell
        level={pillar === 'platform' ? 1 : 2}
        pillar={pillar}
        onNavigate={(href, event) => {
          event?.preventDefault();
          navigate(href);
        }}
      >
        <p>Body</p>
      </LandingShell>,
    );

    const header = within(screen.getByRole('banner'));
    const trigger = header.getByRole('button', {
      name: new RegExp(`Switch mode.*LinearBits ${title}`, 'i'),
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu', { name: 'Switch mode' })).toBeNull();
    expect(header.queryByRole('link', { name: /Linear(Bits)? (Job|ERP)/ })).toBeNull();

    fireEvent.click(trigger);
    const menu = within(await screen.findByRole('menu', { name: 'Switch mode' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getAllByRole('menuitem')).toHaveLength(2);
    expect(menu.queryByRole('menuitem', { name: `LinearBits ${title}` })).toBeNull();
    const modes = { Learn: '/', Job: '/jobs/overview', ERP: '/erp/site' };
    for (const [label, href] of Object.entries(modes)) {
      if (label === title) continue;
      expect(menu.getByRole('menuitem', { name: `LinearBits ${label}` }).getAttribute('href')).toBe(
        href,
      );
    }

    const target = title === 'ERP' ? 'Learn' : 'ERP';
    fireEvent.click(menu.getByRole('menuitem', { name: `LinearBits ${target}` }));
    expect(navigate).toHaveBeenCalledWith(modes[target]);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('returns focus to the logo when Escape closes the mode menu', async () => {
    render(
      <LandingShell level={1} pillar="platform">
        <p>Body</p>
      </LandingShell>,
    );
    const trigger = screen.getByRole('button', { name: /Switch mode/i });
    fireEvent.click(trigger);
    const job = await screen.findByRole('menuitem', { name: 'LinearBits Job' });
    fireEvent.keyDown(job, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Switch mode' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('takes the company Learn CTA to the Learn homepage even when a section id matches', () => {
    window.history.replaceState(null, '', '/company');
    const navigate = vi.fn();
    render(
      <LandingShell
        level={1}
        pillar="platform"
        onNavigate={(href, event) => {
          event?.preventDefault();
          navigate(href);
        }}
      >
        <section id="recall">Company section</section>
      </LandingShell>,
    );
    const cta = within(screen.getByRole('banner')).getByRole('link', {
      name: 'Start learning free',
    });
    expect(cta.getAttribute('href')).toBe('/#recall');
    fireEvent.click(cta);
    expect(navigate).toHaveBeenCalledWith('/#recall');
  });

  it('swaps Sign in for account menu and workspace button when signed in', async () => {
    authMock.isAnonymous = false;
    authMock.userId = 'u-1';
    authMock.profile = { id: 'u-1', email: 'member@linearbits.com' };
    entitlementsMock.effectivePlanId = 'pro';

    render(
      <LandingShell
        level={2}
        pillar="erp"
        crumbs={[{ label: 'LinearBits', href: '/company' }, { label: 'Linear ERP' }]}
      >
        {(viewer) => (
          <p data-testid="state">
            {viewer.signedIn ? 'in' : 'out'}:{viewer.isPaidOrStaff ? 'paid' : 'free'}
          </p>
        )}
      </LandingShell>,
    );
    expect(screen.getByTestId('state').textContent).toBe('in:paid');
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(await screen.findByTestId('auth-user-menu')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open ERP Workspace/i })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Pricing' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Manage billing' })).toBeTruthy();

    // Landmarks stay top-level (banner and contentinfo sit outside <main id="main-content">).
    const main = screen.getByRole('main');
    const banner = screen.getByRole('banner');
    const footer = screen.getByRole('contentinfo');
    expect(main.id).toBe('main-content');
    expect(main.contains(banner)).toBe(false);
    expect(main.contains(footer)).toBe(false);
    expect(within(footer).getByRole('heading', { name: 'Core Modules' })).toBeTruthy();
    expect(within(footer).getByRole('link', { name: 'Point of Sale' }).getAttribute('href')).toBe(
      '/erp/product/pos',
    );
    expect(within(footer).getByRole('link', { name: 'Retail stores' }).getAttribute('href')).toBe(
      '/erp/solutions/retail',
    );
  });

  it('suppresses guest CTA while session is loading so signed-in controls never flicker', () => {
    authMock.loading = true;

    render(
      <LandingShell level={1} pillar="platform">
        <p>Body</p>
      </LandingShell>,
    );
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByTestId('auth-user-menu')).toBeNull();
  });

  it('routes Courses and other learner links to canonical non-404 destinations', () => {
    window.history.replaceState(null, '', '/');
    render(
      <LandingShell level={1} pillar="platform">
        <section id="curriculum">Curriculum section</section>
      </LandingShell>,
    );

    const coursesLink = screen.getByRole('link', { name: 'Courses' });
    expect(coursesLink.getAttribute('href')).toBe('/learn/map');

    expect(screen.getByRole('group', { name: 'Learn' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Technique' })).toBeNull();

    // Canonical Memory Hub, Studio visualizer, and Library URLs for guests/learners
    expect(screen.getByRole('link', { name: 'BigO City' }).getAttribute('href')).toBe(
      '/learn/memory',
    );
    expect(screen.getByRole('link', { name: 'Animation Hub' }).getAttribute('href')).toBe(
      '/learn/studio?item=prep-arrays-two-sum&mode=visualize&focus=problem',
    );
    const footer = within(screen.getByRole('contentinfo'));
    expect(footer.getByRole('link', { name: 'Code Studio' }).getAttribute('href')).toBe(
      '/learn/studio',
    );
    expect(footer.queryByRole('link', { name: 'Problem Library' })).toBeNull();
  });

  it('uses /erp/pricing in the ERP footer and avoids self-linking Explore modules on /erp/product', () => {
    window.history.replaceState(null, '', '/erp/product');
    render(
      <LandingShell level={3} pillar="erp">
        <p>Modules catalog</p>
      </LandingShell>,
    );
    const header = within(screen.getByRole('banner'));
    const group = within(header.getByRole('group', { name: 'ERP' }));
    expect(group.getByRole('link', { name: 'Modules' }).getAttribute('aria-current')).toBe('page');
    expect(header.queryByRole('link', { name: /Explore modules/i })).toBeNull();
    expect(header.getByRole('link', { name: /View pricing/i }).getAttribute('href')).toBe(
      '/erp/pricing',
    );
    const footer = within(screen.getByRole('contentinfo'));
    expect(footer.getByRole('link', { name: 'Pricing' }).getAttribute('href')).toBe('/erp/pricing');
    const legalList = footer.getByRole('heading', { name: 'Account & Legal' }).nextElementSibling;
    expect(legalList?.tagName).toBe('UL');
    expect(
      within(legalList as HTMLElement).getByRole('button', { name: 'Cookie settings' }),
    ).toBeTruthy();
    expect(
      within(legalList as HTMLElement).getByRole('link', { name: 'Software licenses' }),
    ).toBeTruthy();
  });
});
