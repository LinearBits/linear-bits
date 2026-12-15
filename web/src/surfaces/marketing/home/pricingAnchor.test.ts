/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRICING_SECTION_ID, scrollToPricing, wantsPricingAnchor } from './pricingAnchor';

afterEach(() => {
  window.location.hash = '';
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('pricingAnchor', () => {
  it('scrolls the pricing section into view when the landing page is mounted', () => {
    const section = document.createElement('section');
    section.id = PRICING_SECTION_ID;
    document.body.append(section);
    const scrollIntoView = vi.spyOn(section, 'scrollIntoView').mockImplementation(() => {});

    scrollToPricing();

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('stays silent on surfaces that have no pricing section', () => {
    expect(() => scrollToPricing()).not.toThrow();
  });

  it('only claims the anchor for an exact #pricing hash', () => {
    expect(wantsPricingAnchor()).toBe(false);

    window.location.hash = '#pricing-title';
    expect(wantsPricingAnchor()).toBe(false);

    window.location.hash = `#${PRICING_SECTION_ID}`;
    expect(wantsPricingAnchor()).toBe(true);
  });
});
