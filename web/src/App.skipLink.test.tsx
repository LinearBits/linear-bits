// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ settingsOpen: false }),
  useWorkspaceNavigation: () => ({ route: 'mobile' }),
}));

vi.mock('./surfaces/marketing/pages/useCmsPageSlug', () => ({ useCmsPageSlug: () => null }));
vi.mock('./shell/config/MaintenanceBanner', () => ({ MaintenanceBanner: () => null }));
vi.mock('./shell/chrome/AppHeader', () => ({ AppHeader: () => null }));
vi.mock('./shell/chrome/tabs/AppTabStrip', () => ({ AppTabStrip: () => null }));

vi.mock('./shell/routing/routes', () => ({
  ROUTES: { mobile: { label: 'Mobile deck', chrome: 'none' } },
  RouteFallback: () => null,
  ErpSidebarHost: () => null,
  PlatformPaletteSync: () => null,
  Shell: () => <div>Route body</div>,
  routeFeatureAvailability: () => true,
  routeNeedsCatalog: () => false,
}));

vi.mock('./shell/routing/prefetchLearnChunks', () => ({ prefetchLearnBoot: () => {} }));
vi.mock('@/shell/prefetchRouteChunks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shell/prefetchRouteChunks')>()),
  prefetchCatalogProvider: () =>
    Promise.resolve({ CatalogProvider: ({ children }: { children: ReactNode }) => children }),
}));
vi.mock('./surfaces/learning/learn/studio/prefetchStudioSurfaces', () => ({}));

import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { AppFrame } from './App';

describe('AppFrame skip link', () => {
  // Hash-routed surfaces (mobile deck, dojo) parse the hash on every change: a
  // real `#main-content` navigation would drop the learner out of the session.
  it('focuses the main region without navigating to the fragment', () => {
    render(
      <AppHeaderProvider>
        <AppFrame />
      </AppHeaderProvider>,
    );

    const link = screen.getByRole('link', { name: 'Skip to content' });
    const notCancelled = fireEvent.click(link);

    expect(notCancelled).toBe(false);
    expect(document.activeElement).toBe(document.getElementById('main-content'));
  });
});
