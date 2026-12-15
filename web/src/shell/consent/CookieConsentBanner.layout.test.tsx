/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { CookieConsentBanner } from './CookieConsentBanner';
import { resetConsentForTests } from '@/lib/consent/consentStore';

describe('CookieConsentBanner layout', () => {
  afterEach(() => {
    cleanup();
    delete (window as unknown as Record<string, unknown>).__lpConsent;
  });

  it('pads its bottom edge past the home indicator at every width', () => {
    (window as unknown as Record<string, unknown>).__lpConsent = {
      get: () => null,
      set: () => null,
      clear: () => {},
    };
    resetConsentForTests();

    render(<CookieConsentBanner />);
    const classes = screen
      .getByRole('dialog', { name: /cookie preferences/i })
      .className.split(/\s+/);

    // The feedback host keys its launcher stand-down off this class.
    expect(classes).toContain('cookie-consent-shell');
    expect(classes).toContain('inset-x-0');
    expect(classes).toContain('bottom-0');
    expect(classes).toContain('justify-center');
    expect(classes).toContain('pb-[max(0.5rem,env(safe-area-inset-bottom))]');
    expect(classes).not.toContain('sm:right-auto');
    expect(classes).not.toContain('sm:max-w-[20rem]');

    const card = screen.getByRole('dialog', { name: /cookie preferences/i }).firstElementChild;
    expect(card?.className).toContain('max-w-3xl');
    expect(card?.classList.contains('bg-panel')).toBe(true);
    expect(card?.className).toContain('items-center');
    expect(card?.className).not.toContain('flex-col');

    const bodyLine = card?.querySelector('p > span');
    const policyLink = screen.getByRole('link', { name: 'Cookie policy' });
    expect(bodyLine?.className).toContain('block');
    expect(bodyLine?.className).toContain('truncate');
    expect(policyLink.className).toContain('inline-block');
  });
});
