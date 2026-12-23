/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { DEFAULT_DESCRIPTION, LEARNING_ACCESS_CLAIM } from '@/lib/seo/site';
import { AboutMaker } from './AboutMaker';
import {
  consumePricingCompareRequest,
  pricingCompareRequested,
} from '@/surfaces/commerce/billing/pages/pricingCompareIntent';

describe('AboutMaker', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('renders the company profile without a personal portrait', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://linearbits.com');
    const { container } = render(<AboutMaker onOpenLearn={vi.fn()} onOpenPricing={vi.fn()} />);

    expect(screen.getByRole('region', { name: 'LinearBits company profile' })).toBeTruthy();
    expect(container.querySelector('#contact')?.textContent).toContain('Contact LinearBits');
    expect(
      screen.getByRole('heading', {
        name: 'Built so the pattern is still there on interview day.',
      }),
    ).toBeTruthy();
    expect(screen.getAllByText('Linear Bits LLC').length).toBeGreaterThan(0);
    expect(screen.queryByRole('img', { name: /portrait/i })).toBeNull();
    expect(container.querySelector('img[src*="ahmed"]')).toBeNull();
    expect(screen.queryByText('Ahmed Abdelmaaboud')).toBeNull();
    expect(screen.getByRole('link', { name: /hello@linearbits\.com/i }).getAttribute('href')).toBe(
      'mailto:hello@linearbits.com',
    );
    // The source repository is private; a public GitHub link 404s.
    expect(screen.queryByRole('link', { name: /github/i })).toBeNull();
    expect(container.querySelector('a[href*="github.com"]')).toBeNull();
    expect(screen.getByRole('link', { name: 'LinkedIn' }).getAttribute('href')).toBe(
      'https://www.linkedin.com/company/linearbits/',
    );
    expect(screen.getByRole('link', { name: 'Instagram' }).getAttribute('href')).toBe(
      'https://www.instagram.com/linearbits/',
    );
    expect(screen.getByRole('link', { name: 'Facebook' }).getAttribute('href')).toBe(
      'https://www.facebook.com/linearbits/',
    );
    expect(screen.getByText(DEFAULT_DESCRIPTION)).toBeTruthy();
    expect(screen.getByText('01 · Picture it')).toBeTruthy();
    expect(screen.getByText('02 · Rebuild it')).toBeTruthy();
    expect(screen.getByText('03 · Keep it')).toBeTruthy();
    expect(screen.getByText('04 · Apply it')).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: 'Why we built LinearBits',
      }),
    ).toBeTruthy();
  });

  it('uses SPA callbacks for Learn and pricing, not the prep-plan hub', () => {
    const runtime = createTestRuntime();
    const onOpenLearn = vi.fn();
    const onOpenPricing = vi.fn();
    render(
      <RuntimeProvider runtime={runtime}>
        <AboutMaker onOpenLearn={onOpenLearn} onOpenPricing={onOpenPricing} />
      </RuntimeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Explore LinearBits' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare Free and Pro' }));

    expect(onOpenLearn).toHaveBeenCalledOnce();
    expect(onOpenPricing).toHaveBeenCalledOnce();
    // The pricing page opens on the expanded comparison, like the landing links.
    expect(pricingCompareRequested(runtime)).toBe(true);
    consumePricingCompareRequest(runtime);
    expect(screen.getByText(LEARNING_ACCESS_CLAIM)).toBeTruthy();
  });

  it.each(['contact', 'mission'])(
    'lands the footer #%s link on its section after rendering',
    (id) => {
      const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
      const scrolled: string[] = [];
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        value(this: HTMLElement, options: unknown) {
          expect(options).toEqual({ block: 'start' });
          scrolled.push(this.id);
        },
      });
      window.history.replaceState({}, '', `/about#${id}`);
      try {
        render(<AboutMaker onOpenLearn={vi.fn()} onOpenPricing={vi.fn()} />);
        expect(scrolled).toEqual([id]);
      } finally {
        window.history.replaceState({}, '', '/');
        if (original) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', original);
        else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    },
  );
});
