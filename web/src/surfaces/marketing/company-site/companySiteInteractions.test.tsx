/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BIG_O_CITY } from '@linearbits/rooms-3d/big-o-city/world';
import { BIGO_CITY_CAST_IDS } from '@/lib/memory/bigOCityCastSummary';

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
    <button tabIndex={0} type="button" data-testid="auth-user-menu">
      Account
    </button>
  ),
}));

import CompanySitePage from './CompanySitePage';
import { Contact } from './sections/Contact';

describe('Company landing showcase (/company) & session awareness', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/company');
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

  it('showcases the synchronized Triptych, Memory Language, Complexity Stairs, Recall drill, Animations, and all 7 courses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ enabled: false, plans: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await act(async () => {
      render(<CompanySitePage />);
    });

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toContain('Never forget an algorithm.');
    expect(h1.textContent).toContain('Recall in seconds.');

    // Hero Triptych 4 algorithm pattern tabs
    const heroWorkbench = screen.getByTestId('studio-memory-workbench');
    const heroTabs = heroWorkbench.querySelectorAll('[role="tab"]');
    expect(Array.from(heroTabs).map((t) => t.textContent)).toEqual([
      'Hash Map',
      'BFS Queue',
      'Two Pointers',
      'Backtracking',
    ]);

    // Step animation frame & switch code language to Go
    fireEvent.click(screen.getByRole('button', { name: 'Step' }));
    expect(heroWorkbench.textContent).toContain('Frame 2/3');
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(heroWorkbench.textContent).toContain('func twoSum');

    // Interactive Recall mode inside Hero Triptych
    fireEvent.click(screen.getByRole('button', { name: /Test recall now/i }));
    fireEvent.click(screen.getByRole('button', { name: /^if j, ok := seen\[target-x\]; ok/i }));
    expect(screen.getAllByRole('status').some((el) => /Locked/i.test(el.textContent ?? ''))).toBe(
      true,
    );

    // Switch pattern tab to BFS Queue and verify Python/Go recall works
    fireEvent.click(heroTabs[1]!);
    fireEvent.click(screen.getByRole('button', { name: 'Python' }));
    fireEvent.click(screen.getByRole('button', { name: /ring_size = len\(q\)/i }));
    expect(screen.getAllByRole('status').some((el) => /Locked/i.test(el.textContent ?? ''))).toBe(
      true,
    );

    // Memory Language Grammar v3.1 decoder & Complexity Staircase
    fireEvent.click(screen.getByRole('tab', { name: 'Zero-Indegree' }));
    expect(screen.getByText(/First mismatched index only/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /O\(n!\)\s*Permutation Fan/i }));
    expect(screen.getByText(/3\.6M ops/i)).toBeTruthy();

    // Recall in Seconds speed drill
    fireEvent.click(screen.getByRole('button', { name: /hi = mid\s+# keep feasible boundary/i }));
    expect(
      screen.getAllByRole('status').some((el) => /Recalled in/i.test(el.textContent ?? '')),
    ).toBe(true);

    // Animation Hub visualizer switcher
    fireEvent.click(screen.getByRole('button', { name: 'QuickSort Bars' }));
    expect(screen.getByText(/Pivot 54/i)).toBeTruthy();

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

    // Technique & Pricing removed from /, while header and SuiteShowcase link to Jobs & ERP
    expect(document.getElementById('technique')).toBeNull();
    expect(document.getElementById('pricing')).toBeNull();
    expect(screen.getByRole('link', { name: 'Explore Linear Jobs' }).getAttribute('href')).toBe(
      '/jobs/overview',
    );
    expect(screen.getByRole('link', { name: 'Explore Linear ERP' }).getAttribute('href')).toBe(
      '/erp/site',
    );
    expect(screen.getByRole('button', { name: /Pause reel|Play reel/i })).toBeTruthy();
  });

  it('hides cold-visitor contact, FAQ & guest pitches for signed-in Pro members', async () => {
    authMock.isAnonymous = false;
    authMock.userId = 'u-pro';
    authMock.profile = { id: 'u-pro', email: 'pro@linearbits.com' };
    entitlementsMock.effectivePlanId = 'pro';

    render(<CompanySitePage />);

    expect(await screen.findByTestId('auth-user-menu')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByText(/Practice free\. Go Pro/i)).toBeNull();
    expect(screen.queryByText(/Send us a note/i)).toBeNull();
    expect(document.getElementById('pricing')).toBeNull();
    expect(document.getElementById('technique')).toBeNull();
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
    window.history.replaceState(null, '', '/company#contact');

    await act(async () => {
      render(<CompanySitePage />);
    });

    const contactDetails = document.getElementById('contact') as HTMLDetailsElement;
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

  it('routes Two Sum hash-map CTAs to prep-arrays-two-sum and distinguishes 11 cast guides from 16 3D districts', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ enabled: false, plans: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === '(prefers-reduced-motion: reduce)',
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );

    try {
      await act(async () => {
        render(<CompanySitePage />);
      });

      // Lower CTA promises the Two Sum hash-map room and must open prep-arrays-two-sum,
      // not two-sum-sorted (Two Sum II / opposing two pointers).
      const lowerCtaHeading = screen.getByRole('heading', {
        name: /Lock in your first invariant right now/i,
      });
      const lowerCtaBand = lowerCtaHeading.closest('.lbx-cta') as HTMLElement;
      expect(lowerCtaBand.textContent).toContain('Two Sum room');
      expect(lowerCtaBand.textContent).toContain('hash-map trace');
      expect(
        within(lowerCtaBand)
          .getByRole('link', { name: /Start learning free/i })
          .getAttribute('href'),
      ).toBe('/learn/studio?item=prep-arrays-two-sum');

      // Animation showcase Two Sum link must also open Two Sum (hash map) visualize mode.
      expect(
        screen.getByRole('link', { name: /Step Two Sum live in Studio/i }).getAttribute('href'),
      ).toBe('/learn/studio?item=prep-arrays-two-sum&mode=visualize&focus=problem');

      // Hero BigO City stat & 3D palace teaser match the 16 interactive 3D Big O City districts,
      // while the Act III cast card counts the 11 character guides.
      const heroSection = document.getElementById('top') as HTMLElement;
      expect(within(heroSection).getByText(`${BIG_O_CITY.rooms.length} 3D districts`)).toBeTruthy();

      const memorySection = document.getElementById('memory-language') as HTMLElement;
      expect(within(memorySection).getByText(`${BIGO_CITY_CAST_IDS.length} guides`)).toBeTruthy();
      expect(
        within(memorySection).getByText(
          new RegExp(`${BIG_O_CITY.rooms.length} interactive 3D districts`),
        ),
      ).toBeTruthy();
    } finally {
      matchMediaSpy.mockRestore();
    }
  });
});
