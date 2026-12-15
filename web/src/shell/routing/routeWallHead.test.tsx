/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

vi.mock('@/platform/api/platformClient', () => ({
  platformFetchResult: vi.fn().mockResolvedValue({ ok: true, data: {} }),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn(), enterBrowse: vi.fn(), canvasVariant: null }),
}));
vi.mock('@/shell/config/loadMemoryRoomOverrides', () => ({
  loadMemoryRoomOverrides: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/shell/config/loadMemoryRoomAnnotations', () => ({
  loadMemoryRoomAnnotations: vi.fn().mockResolvedValue(undefined),
}));
/** The plan decision is FeaturePlanGate's (tested there); this pins what the route hands it. */
vi.mock('@/surfaces/learning/learn/premium/FeaturePlanGate', () => ({
  FeaturePlanGate: ({ wallHead }: { children: ReactNode; wallHead?: ReactNode }) => (
    <div data-testid="plan-wall">{wallHead}</div>
  ),
}));

import { SiteConfigProvider } from '@/shell/config/SiteConfigProvider';
import { RouteGuard, type RouteEntry } from './routes';

function Page() {
  return <div>Page body</div>;
}

async function renderWalled(entry: RouteEntry) {
  document.title = 'Previous page · LinearBits';
  render(
    <SiteConfigProvider>
      <RouteGuard entry={entry} />
    </SiteConfigProvider>,
  );
  await screen.findByTestId('plan-wall');
}

describe('a plan-walled route names its own tab', () => {
  afterEach(cleanup);

  it('keeps the page SEO row while the wall stands in for an indexable page', async () => {
    await renderWalled({
      Component: Page,
      label: 'Memory House — walkable rooms',
      planFeature: 'problem_scenes',
      seo: 'learn-memory-rooms',
    });
    await waitFor(() => {
      expect(document.title).toBe('Memory House · LinearBits');
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
        'index,follow',
      );
    });
  });

  it('titles a route without an SEO row from its label, noindex', async () => {
    await renderWalled({ Component: Page, label: 'Collaboration', planFeature: 'canvas' });
    await waitFor(() => {
      expect(document.title).toBe('Collaboration · LinearBits');
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
        'noindex,nofollow',
      );
    });
    expect(screen.queryByText('Page body')).toBeNull();
  });
});
