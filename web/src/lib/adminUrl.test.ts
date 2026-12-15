import { describe, expect, it } from 'vitest';
import { getAdminUrl, platformAdminUrl } from './adminUrl';

describe('getAdminUrl', () => {
  it('builds in-app console paths', () => {
    expect(getAdminUrl()).toBe('/admin');
    expect(getAdminUrl('/content')).toBe('/admin/content');
    expect(getAdminUrl('billing-catalog')).toBe('/admin/billing-catalog');
  });
});

describe('platformAdminUrl', () => {
  it('points every ERP platform entry at the console module', () => {
    expect(platformAdminUrl()).toBe('/admin/erp');
    expect(platformAdminUrl('health')).toBe('/admin/erp?tab=health');
    expect(platformAdminUrl('users', 'ada@example.com')).toBe(
      '/admin/erp?tab=users&q=ada%40example.com',
    );
  });
});
