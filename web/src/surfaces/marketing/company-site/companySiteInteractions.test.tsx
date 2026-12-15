/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompanyOverview } from '@linearbits/shared';

const billingMocks = vi.hoisted(() => ({
  startCheckout: vi.fn(),
  submitCompanyContact: vi.fn(),
  fetchCompanyOverview: vi.fn(async (): Promise<CompanyOverview | null> => null),
}));

vi.mock('@linearbits/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared')>();
  return {
    ...actual,
    startCheckout: billingMocks.startCheckout,
    submitCompanyContact: billingMocks.submitCompanyContact,
    fetchCompanyOverview: billingMocks.fetchCompanyOverview,
  };
});

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    loading: false,
    isAnonymous: false,
    profile: { id: 'u-1', email: 'member@linearbits.com' },
    userId: 'u-1',
  }),
}));

import { ErpOtherProductBand } from './components/ErpOtherProductBand';
import { HeroTrackPreview } from './components/HeroTrackPreview';
import { Reveal } from './components/Reveal';
import { TrackShowcase } from './components/TrackShowcase';
import { CommandPalette } from './components/CommandPalette';
import { OPEN_PALETTE_EVENT } from './lib/commandPalette';
import { useBillingCheckout } from './hooks/useBillingCheckout';
import { Contact } from './sections/Contact';
import { Pricing } from './sections/Pricing';
import { CompanyOverviewProvider } from './shell/CompanyOverviewProvider';
import { SessionProvider } from './shell/SessionProvider';
import { SiteHeader } from './shell/SiteHeader';

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <CompanyOverviewProvider>{children}</CompanyOverviewProvider>
    </SessionProvider>
  );
}

describe('company-site interaction and performance regressions', () => {
  const origIO = globalThis.IntersectionObserver;
  const origRO = globalThis.ResizeObserver;
  const origRAF = globalThis.requestAnimationFrame;
  const origCAF = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    cleanup();
    globalThis.IntersectionObserver = origIO;
    globalThis.ResizeObserver = origRO;
    globalThis.requestAnimationFrame = origRAF;
    globalThis.cancelAnimationFrame = origCAF;
    vi.restoreAllMocks();
  });

  it('HeroTrackPreview supports mouse and keyboard WAI-ARIA tab switching across all tracks', () => {
    render(
      <Providers>
        <HeroTrackPreview />
      </Providers>,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs[0]?.getAttribute('tabindex')).toBe('0');
    expect(tabs[1]?.getAttribute('tabindex')).toBe('-1');
    expect(
      screen.getByRole('link', { name: 'Open Full-Stack Hub' }).getAttribute('href'),
    ).toContain('/learn/tech');

    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[1]);
    expect(screen.getByRole('link', { name: 'Open Coding Studio' }).getAttribute('href')).toContain(
      '/learn/studio',
    );

    fireEvent.keyDown(tabs[1]!, { key: 'End' });
    expect(tabs[2]?.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('link', { name: 'Open Career Hub' }).getAttribute('href')).toContain(
      '/jobs',
    );
  });

  it('TrackShowcase and ErpOtherProductBand link cleanly without gating public ERP previews', () => {
    render(
      <Providers>
        <TrackShowcase />
        <ErpOtherProductBand />
      </Providers>,
    );

    expect(
      new URL(screen.getByRole('link', { name: 'Explore Memory System' }).getAttribute('href')!)
        .pathname,
    ).toBe('/learn/memory');
    expect(
      new URL(screen.getByRole('link', { name: 'Explore Linear ERP' }).getAttribute('href')!)
        .pathname,
    ).toBe('/erp');
    expect(
      new URL(screen.getByRole('link', { name: 'POS & Storefront' }).getAttribute('href')!)
        .pathname,
    ).toBe('/erp/product/pos');
    expect(
      new URL(screen.getByRole('link', { name: 'ERP pricing' }).getAttribute('href')!).pathname,
    ).toBe('/erp/pricing');
  });

  it('Pricing renders the fallback free & Pro CTAs when the catalog endpoint returns empty', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ enabled: false, plans: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(
      <Providers>
        <Pricing />
      </Providers>,
    );

    expect(await screen.findByTestId('pricing-fallback')).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalled();
    expect(
      new URL(screen.getByRole('link', { name: 'View Linear ERP pricing' }).getAttribute('href')!)
        .pathname,
    ).toBe('/erp/pricing');
  });

  it('Reveal cancels queued requestAnimationFrame on unmount', () => {
    globalThis.IntersectionObserver = class {
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    } as unknown as typeof IntersectionObserver;
    const cancelSpy = vi.fn();
    globalThis.requestAnimationFrame = vi.fn(() => 42);
    globalThis.cancelAnimationFrame = cancelSpy;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 100,
      height: 50,
      top: 10,
      left: 0,
      right: 100,
      bottom: 60,
      x: 0,
      y: 10,
      toJSON: () => ({}),
    });

    const { unmount } = render(
      <Reveal>
        <span>Hello</span>
      </Reveal>,
    );
    unmount();
    expect(cancelSpy).toHaveBeenCalledWith(42);
  });

  it('Contact validates email shape and recovers cleanly from network errors', async () => {
    const { container } = render(<Contact />);
    const form = container.querySelector('form') as HTMLFormElement;
    (form.querySelector('[name="name"]') as HTMLInputElement).value = 'Ada';
    (form.querySelector('[name="email"]') as HTMLInputElement).value = 'not-an-email';
    (form.querySelector('[name="message"]') as HTMLTextAreaElement).value = 'Hello world';

    await act(async () => {
      fireEvent.submit(form);
    });
    expect(billingMocks.submitCompanyContact).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('valid email');

    (form.querySelector('[name="email"]') as HTMLInputElement).value = 'ada@example.com';
    billingMocks.submitCompanyContact.mockRejectedValueOnce(new Error('network down'));

    await act(async () => {
      fireEvent.submit(form);
    });
    expect(billingMocks.submitCompanyContact).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toContain('Could not reach our servers');
    expect((form.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('useBillingCheckout clears busy state on rejection and blocks unsafe redirect URLs', async () => {
    let api!: ReturnType<typeof useBillingCheckout>;
    function Probe() {
      api = useBillingCheckout();
      return <div data-busy={String(api.busy)}>{api.error}</div>;
    }
    render(
      <Providers>
        <Probe />
      </Providers>,
    );

    billingMocks.startCheckout.mockRejectedValueOnce(new Error('timeout'));
    await act(async () => {
      await api.startProCheckout();
    });
    expect(api.busy).toBe(false);
    expect(api.error).toContain('Could not reach billing service');

    billingMocks.startCheckout.mockResolvedValueOnce({
      ok: true,
      data: { url: 'javascript:alert(1)' },
    });
    await act(async () => {
      await api.startProCheckout();
    });
    expect(api.busy).toBe(false);
    expect(api.error).toBe('Could not start checkout.');
  });

  it('CommandPalette holds back a product the API marks coming soon and does not hijack focus on anchor scroll', async () => {
    billingMocks.fetchCompanyOverview.mockResolvedValueOnce({
      name: 'LinearBits',
      tagline: '',
      mission: '',
      services: [{ id: 'erp', name: 'Linear ERP', tagline: 'Paused.', status: 'soon' }],
    });
    const scrollIntoView = vi.fn();
    const targetSection = document.createElement('section');
    targetSection.id = 'products';
    targetSection.scrollIntoView = scrollIntoView;
    document.body.appendChild(targetSection);

    const opener = document.createElement('button');
    document.body.appendChild(opener);
    const openerFocus = vi.spyOn(opener, 'focus');
    opener.focus();
    openerFocus.mockClear();

    render(
      <Providers>
        <CommandPalette />
      </Providers>,
    );
    await act(async () => {});

    act(() => {
      window.dispatchEvent(new CustomEvent(OPEN_PALETTE_EVENT));
    });

    const erpOption = screen.getByText('Linear ERP').closest('[role="option"]') as HTMLElement;
    expect(erpOption.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(erpOption);
    expect(window.location.hash).toBe('');
    // Palette remains open because disabled option was not executed.
    expect(screen.getByRole('dialog')).toBeTruthy();

    const inventoryOption = screen.getByText('Inventory').closest('[role="option"]') as HTMLElement;
    expect(inventoryOption.getAttribute('aria-disabled')).toBe('true');

    const productsOption = screen
      .getByText('Products', { selector: 'span' })
      .closest('[role="option"]') as HTMLElement;
    fireEvent.click(productsOption);

    expect(scrollIntoView).toHaveBeenCalled();
    expect(openerFocus).not.toHaveBeenCalled();
    targetSection.remove();
    opener.remove();
  });

  it('opens the product links on activation and returns focus on Escape', () => {
    render(
      <Providers>
        <SiteHeader />
      </Providers>,
    );

    const trigger = screen.getByRole('button', { name: 'Products' });
    const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!;
    trigger.focus();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hasAttribute('inert')).toBe(true);
    fireEvent.click(trigger);
    const catalog = screen.getByRole('link', { name: 'See all products' });
    expect(panel.hasAttribute('inert')).toBe(false);
    catalog.focus();
    fireEvent.keyDown(catalog, { key: 'Escape' });
    expect(panel.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(trigger);
  });

  it('restores desktop menu focus when the breakpoint hides a focused link before resize', () => {
    let resize: (() => void) | undefined;
    const desktop = {
      matches: true,
      addEventListener: (_: string, listener: () => void) => {
        resize = listener;
      },
      removeEventListener: (_: string, listener: () => void) => {
        if (resize === listener) resize = undefined;
      },
    };
    vi.spyOn(window, 'matchMedia').mockReturnValue(desktop as unknown as MediaQueryList);
    render(
      <Providers>
        <SiteHeader />
      </Providers>,
    );

    const trigger = screen.getByRole('button', { name: 'Products' });
    fireEvent.click(trigger);
    const link = screen.getByRole('link', { name: 'See all products' });
    link.focus();
    fireEvent.focusOut(link, { relatedTarget: null });
    act(() => {
      desktop.matches = false;
      resize?.();
    });

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'LinearBits home' }));
  });

  it('moves focus to the visible header when the mobile drawer closes on resize', () => {
    let mqListener: ((e: MediaQueryListEvent) => void) | null = null;
    const mqMock = {
      matches: false,
      media: '(min-width: 1024px)',
      addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => {
        mqListener = fn;
      },
      removeEventListener: vi.fn(),
    };
    const matchMedia = vi
      .spyOn(window, 'matchMedia')
      .mockReturnValue(mqMock as unknown as MediaQueryList);

    render(
      <Providers>
        <SiteHeader />
      </Providers>,
    );

    const trigger = screen.getByRole('button', { name: 'Open menu' });
    const focusSpy = vi.spyOn(trigger, 'focus');
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(matchMedia).toHaveBeenCalledWith(mqMock.media);

    act(() => {
      mqMock.matches = true;
      mqListener?.({ matches: true } as MediaQueryListEvent);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(focusSpy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'LinearBits home' }));
  });
});
