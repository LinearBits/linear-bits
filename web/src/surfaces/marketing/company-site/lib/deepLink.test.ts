import { describe, expect, it } from 'vitest';
import { companySectionFor } from './deepLink';

describe('companySectionFor', () => {
  it('maps the old ERP company pages onto sections', () => {
    expect(companySectionFor('/company/services')).toBe('products');
    expect(companySectionFor('/company/plans')).toBe('pricing');
    expect(companySectionFor('/company/faq')).toBe('faq');
    expect(companySectionFor('/company/contact')).toBe('contact');
    expect(companySectionFor('/erp/company/plans')).toBe('pricing');
  });

  it('leaves the landing page and unknown pages at the top', () => {
    expect(companySectionFor('/company')).toBeNull();
    expect(companySectionFor('/company/')).toBeNull();
    expect(companySectionFor('/company/nope')).toBeNull();
    expect(companySectionFor('/')).toBeNull();
  });
});
