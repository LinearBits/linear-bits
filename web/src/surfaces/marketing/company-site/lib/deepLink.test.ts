import { describe, expect, it } from 'vitest';
import { companySectionFor, companyTargetSection } from './deepLink';

describe('companySectionFor', () => {
  it('maps the old ERP company pages onto sections', () => {
    expect(companySectionFor('/company/services')).toBe('products');
    expect(companySectionFor('/company/plans')).toBe('pricing');
    expect(companySectionFor('/company/faq')).toBe('faq');
    expect(companySectionFor('/company/contact')).toBe('contact');
    expect(companySectionFor('/erp/company/plans')).toBe('pricing');
    expect(companySectionFor('/company/interviews')).toBe('interview-prep');
  });

  it('leaves the landing page and unknown pages at the top', () => {
    expect(companySectionFor('/company')).toBeNull();
    expect(companySectionFor('/company/')).toBeNull();
    expect(companySectionFor('/company/nope')).toBeNull();
    expect(companySectionFor('/')).toBeNull();
  });

  it('resolves explicit hash anchors on / and /company ahead of path fallbacks', () => {
    expect(companyTargetSection('/', '#curriculum')).toBe('curriculum');
    expect(companyTargetSection('/', '#technique')).toBe('technique');
    expect(companyTargetSection('/', '#pricing')).toBe('pricing');
    expect(companyTargetSection('/', '#contact')).toBe('contact');
    expect(companyTargetSection('/', '#interview-prep')).toBe('interview-prep');
    expect(companyTargetSection('/company/services', '#pricing')).toBe('pricing');
    expect(companyTargetSection('/', '#unknown-anchor')).toBeNull();
  });
});
