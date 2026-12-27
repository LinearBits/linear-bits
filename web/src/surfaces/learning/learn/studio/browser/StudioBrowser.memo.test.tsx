// @vitest-environment happy-dom

import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { buildCatalog } from '@/content/catalog';
import { CatalogContextProvider, type CatalogState } from '@/content/catalogLive';
import { setLiveCatalog } from '@/content/catalogStore';
import { setLiveTaxonomy } from '@/content/taxonomyLive';
import type { ItemDef } from '@/content/types';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { resetStudyListsForTests } from '@/store/persistence/studyLists';
import { StudioGallery } from './StudioBrowser';
import { StudioLibraryGroupedView } from './StudioLibraryGroupedView';

let runtime: AppRuntime;
const render = (ui: ReactElement) =>
  rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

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

vi.mock('@/store/learn/prefetchStudioBodies', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/learn/prefetchStudioBodies')>()),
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
  runtime = createTestRuntime();
  window.history.replaceState(null, '', '/learn/studio?page=gallery');
  nav.activeTrackId = null;
  nav.activeCategoryId = null;
  setLiveTaxonomy(null, runtime);
  setLiveCatalog(makeCatalog(), 'static', runtime);
});

afterEach(() => {
  cleanup();
  resetStudyListsForTests();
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

  it('computes learningStateFor once per item in StudioLibraryGroupedView and skips re-computing on group collapse', () => {
    const items: ItemDef[] = Array.from({ length: 12 }, (_, i) => ({
      id: `item-${i}`,
      kind: 'problem',
      pluginId: `item-${i}`,
      title: `Problem ${i}`,
      difficulty: i % 2 === 0 ? 'Easy' : 'Medium',
    }));
    const catalog = buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays',
        topics: [
          { id: 'two-pointers', title: 'Two Pointers', items: items.slice(0, 6) },
          { id: 'sliding-window', title: 'Sliding Window', items: items.slice(6) },
        ],
      },
    ]);
    setLiveCatalog(catalog, 'static', runtime);

    const learningStateFor = vi.fn(() => ({
      attempted: false,
      completed: false,
      mastered: false,
      status: 'not-started' as const,
      countsTowardCompletion: true,
    }));

    render(
      <StudioLibraryGroupedView
        items={catalog.items}
        learningStateFor={learningStateFor}
        onOpen={vi.fn()}
      />,
    );

    expect(learningStateFor).toHaveBeenCalledTimes(catalog.items.length);

    // Collapsing one group does not re-run learningStateFor across items.
    const groupToggle = screen.getAllByRole('button', { expanded: true })[0]!;
    fireEvent.click(groupToggle);
    expect(learningStateFor).toHaveBeenCalledTimes(catalog.items.length);
  });
});
