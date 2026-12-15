import { describe, expect, it, vi } from 'vitest';
import { newTabProps, resolveSurfaceHref, type ServiceHrefResolvers } from './serviceHref';

const urls: ServiceHrefResolvers = {
  appUrl: (path = '') => `https://linearbits.com${path}`,
  jobUrl: (path = '') => `https://linearbits.com/jobs${path}`,
  erpUrl: (path = '') => `https://linearbits.com/erp${path}`,
};

describe('newTabProps', () => {
  it('opens other origins in a new tab', () => {
    expect(newTabProps('https://example.com')).toEqual({
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    expect(newTabProps('//example.com')).toEqual({
      target: '_blank',
      rel: 'noopener noreferrer',
    });
  });

  it('keeps product links on this origin in the same tab', () => {
    expect(newTabProps('/jobs')).toEqual({});
    vi.stubGlobal('location', new URL('https://linearbits.com/'));
    try {
      expect(newTabProps('https://linearbits.com/learn')).toEqual({});
      expect(newTabProps('https://example.com')).toEqual({
        target: '_blank',
        rel: 'noopener noreferrer',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps in-page and contact schemes in the same tab', () => {
    expect(newTabProps('#products')).toEqual({});
    expect(newTabProps('#pricing')).toEqual({});
    expect(newTabProps('mailto:hi@example.com')).toEqual({});
    expect(newTabProps('tel:+15551212')).toEqual({});
    expect(newTabProps('')).toEqual({});
  });
});

describe('resolveSurfaceHref', () => {
  it('routes job surfaces under /jobs', () => {
    expect(resolveSurfaceHref('job', '/pipeline', urls)).toBe(
      'https://linearbits.com/jobs/pipeline',
    );
    expect(resolveSurfaceHref('job', '', urls)).toBe('https://linearbits.com/jobs');
  });

  it('routes LinearBits Learn to the learn path on the main app host', () => {
    expect(resolveSurfaceHref('app', '/learn/studio', urls)).toBe(
      'https://linearbits.com/learn/studio',
    );
  });

  it('routes ERP under /erp, falling back to the contact form without an ERP host', () => {
    expect(resolveSurfaceHref('erp', '/product/pos', urls)).toBe(
      'https://linearbits.com/erp/product/pos',
    );
    expect(resolveSurfaceHref('erp', '', urls)).toBe('https://linearbits.com/erp');
    expect(resolveSurfaceHref('erp', '', { ...urls, erpUrl: () => null })).toBe('#contact');
  });

  it('defaults unspecified surfaces to the main app', () => {
    expect(resolveSurfaceHref(undefined, '/learn/plans', urls)).toBe(
      'https://linearbits.com/learn/plans',
    );
  });
});
