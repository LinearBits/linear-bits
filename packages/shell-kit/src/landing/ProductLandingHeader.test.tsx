import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ProductLandingHeader } from './ProductLandingHeader';
import { landingHref } from './landingNav';

afterEach(cleanup);

describe('standalone landing header', () => {
  it.each(['/erp/', '/jobs/'])('keeps product URLs rooted once for asset base %s', (base) => {
    expect(landingHref('/erp/site', base)).toBe('/erp/site');
    expect(landingHref('/jobs/search', base)).toBe('/jobs/search');
    expect(landingHref('/', base)).toBe('/');
    expect(landingHref('#pricing', base)).toBe('#pricing');
  });

  it('retains custom prefixes and external links', () => {
    expect(landingHref('/erp/site', '/demo/')).toBe('/demo/erp/site');
    expect(landingHref('https://example.org/', '/demo/')).toBe('https://example.org/');
  });

  it('opens by keyboard and sends the selected product through the supplied navigator', async () => {
    const onNavigate = vi.fn();
    render(
      <ProductLandingHeader mode="jobs" onNavigate={onNavigate}>
        <a href="/jobs/search">Browse roles</a>
      </ProductLandingHeader>,
    );
    const trigger = screen.getByRole('button', { name: /Switch mode.*Jobs/ });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const erp = await screen.findByRole('menuitem', { name: 'LinearBits ERP' });
    expect(erp.getAttribute('href')).toBe('/erp/site');
    expect(screen.queryByRole('menuitem', { name: 'LinearBits Jobs' })).toBeNull();
    fireEvent.click(erp);
    expect(onNavigate).toHaveBeenCalledWith('/erp/site', expect.anything());
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('link', { name: 'Browse roles' })).toBeTruthy();
  });
});
