/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { setNotebookSkinEnabled } from '@/lib/content/notebookSkin';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RouteFallback, routeFallbackVariantFromLocation } from './routes';

describe('RouteFallback', () => {
  it('paints a lesson with the classic skeleton when the notebook skin is off', () => {
    const runtime = createTestRuntime();
    setNotebookSkinEnabled(false, runtime);
    try {
      expect(
        routeFallbackVariantFromLocation('/learn/studio', '?item=arrays-fixed-window', runtime),
      ).toBe('lesson');
      expect(
        routeFallbackVariantFromLocation('/learn/studio', '?item=binary-search', runtime),
      ).toBe('studio');
    } finally {
      setNotebookSkinEnabled(true, runtime);
    }
  });

  afterEach(cleanup);

  it('selects the Library grid for an unfocused workspace entry', () => {
    expect(routeFallbackVariantFromLocation('/learn/studio', '?page=gallery')).toBe('library');
    expect(routeFallbackVariantFromLocation('/workspace/')).toBe('library');
  });

  it('selects the Studio notebook when an item is opening', () => {
    expect(
      routeFallbackVariantFromLocation('/learn/studio', '?item=two-sum-sorted&focus=problem'),
    ).toBe('studio');
  });

  it.each([
    ['/learn', '', 'dashboard'],
    ['/learn/plans', '', 'plans'],
    ['/plans/', '', 'plans'],
    ['/learn/studio', '?item=binary-search', 'studio'],
    ['/learn/studio', '?item=dijkstra', 'studio'],
    ['/learn/studio', '?item=go-tiny-program-shape-output', 'studio'],
    // Every lesson is a two-page lesson book now, like a problem.
    ['/learn/studio', '?item=arrays-fixed-window', 'studio'],
    ['/learn/studio', '?item=arrays-checkpoint', 'checkpoint'],
    ['/learn/memory-rooms', '', 'page'],
  ] as const)('paints %s%s as the %s skeleton', (pathname, search, variant) => {
    expect(routeFallbackVariantFromLocation(pathname, search)).toBe(variant);
  });

  it.each([
    ['dashboard', 'Preparing My Learning'],
    ['plans', 'Preparing Practice'],
    ['lesson', 'Preparing the lesson'],
    ['checkpoint', 'Preparing the checkpoint'],
  ] as const)('labels the %s skeleton for assistive tech', (variant, name) => {
    render(<RouteFallback variant={variant} />);
    expect(screen.getByRole('status', { name }).getAttribute('data-route-skeleton')).toBe(variant);
  });

  it('renders an accessible route-shaped status shell', () => {
    render(<RouteFallback variant="studio" />);

    const status = screen.getByRole('status', { name: 'Preparing the Studio notebook' });
    expect(status.getAttribute('data-route-skeleton')).toBe('studio');
    expect(status.querySelector('.route-shell-skeleton__notebook')).toBeTruthy();
  });
});
