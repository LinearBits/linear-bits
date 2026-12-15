// @vitest-environment happy-dom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { buildCatalog } from '@/content/catalog';
import { CatalogContextProvider, type CatalogState } from '@/content/catalogLive';
import { setLiveCatalog } from '@/content/catalogStore';
import { setLiveTaxonomy } from '@/content/taxonomyLive';
import { StudioGallery } from './StudioBrowser';

const nav = vi.hoisted(() => ({
  activeTrackId: null as string | null,
  activeCategoryId: null as string | null,
  enterBrowse: vi.fn(),
  openProblem: vi.fn(),
  enterCourseMap: vi.fn(),
  problemSourceNotice: null as { itemId: string; itemTitle: string } | null,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => null,
}));

vi.mock('@/store/study', async () => {
  const actual = await vi.importActual<typeof import('@/store/study')>('@/store/study');
  return {
    ...actual,
    useLearningStateResolver: () => () => ({
      attempted: false,
      completed: false,
      mastered: false,
      status: 'not-started',
      countsTowardCompletion: false,
    }),
  };
});

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useIsPracticeBlocked: () => () => false,
    useCatalogItemVerdict: () => () => ({ locked: false }),
  };
});

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    catalog: [],
    loading: false,
    can: () => false,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));

vi.mock('@/surfaces/learning/learn/studio/prefetchStudioSurfaces', () => ({
  prefetchStudioItem: vi.fn(),
}));

function makeCatalog() {
  return buildCatalog([
    {
      id: 'golang-tiny',
      title: 'Micro Coding',
      topics: [
        {
          id: 'go-values-types',
          title: 'Values & Types',
          items: [{ id: 'go-values-types-zero-values', kind: 'reading', title: 'Zero values' }],
        },
      ],
    },
  ]);
}

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/studio?page=gallery');
  nav.activeTrackId = null;
  nav.activeCategoryId = null;
  setLiveTaxonomy(null);
  setLiveCatalog(makeCatalog(), 'static');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('StudioGallery library table memoization', () => {
  it('shows the bundled library if the first live catalog stalls', () => {
    vi.useFakeTimers();
    const staticCatalog = makeCatalog();
    const state = (
      catalog: CatalogState['catalog'],
      loading: boolean,
      source: 'static' | 'api',
    ) => ({
      catalog,
      loading,
      source,
      catalogSource: source,
      error: null,
      catalogError: null,
      refresh: async () => undefined,
    });
    const { rerender } = render(
      <CatalogContextProvider value={state(staticCatalog, true, 'static')}>
        <StudioGallery />
      </CatalogContextProvider>,
    );
    expect(screen.getByText('Loading library…')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();

    act(() => vi.advanceTimersByTime(1_200));
    expect(screen.getByRole('table')).toBeTruthy();

    rerender(
      <CatalogContextProvider value={state(staticCatalog, false, 'api')}>
        <StudioGallery />
      </CatalogContextProvider>,
    );
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByText('Zero values')).toBeTruthy();
  });

  it('keeps the problem table mounted while the search draft changes', () => {
    render(<StudioGallery />);
    expect(screen.getByRole('table')).toBeTruthy();

    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    for (const value of ['z', 'ze', 'zer']) {
      fireEvent.change(search, { target: { value } });
    }
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByTestId('studio-gallery-typeahead')).toBeTruthy();
  });
});
