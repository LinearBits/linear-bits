/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { bookmarksSnapshot, setBookmarks } from '@/store/persistence/bookmarks';
import { DEFAULT_DOCUMENT_TITLE } from '@/hooks/useDocumentTitle';
import { PLATFORM_TITLE } from '@/lib/seo/site';

vi.mock('@/store/workspace', () => {
  const workspace = {
    activeTrackId: null,
    activeCategoryId: null,
    backToBrowse: vi.fn(),
    setMode: vi.fn(),
    enterProblemInMode: vi.fn(),
  };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});

const isMobileMock = vi.hoisted(() => ({ value: false }));
vi.mock('@/lib/utils/useMediaQuery', () => ({
  useIsMobile: () => isMobileMock.value,
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  Btn: ({
    icon: _icon,
    variant: _variant,
    size: _size,
    children,
    ...rest
  }: Record<string, unknown> & { children?: ReactNode }) => (
    <button type="button" tabIndex={0} {...rest}>
      {children}
    </button>
  ),
  CanvasFrameProvider: ({ children }: { children: ReactNode }) => children,
  CanvasStaticProvider: ({ children }: { children: ReactNode }) => children,
  CanvasActionsProvider: ({ children }: { children: ReactNode }) => children,
  useCanvasFrame: () => ({ player: { total: 1 } }),
  useCanvasStatic: () => ({
    item: { id: 'two-sum', title: 'Two sum', difficulty: 'medium', tags: [] },
    plugin: { meta: { static: false } },
  }),
  DEFAULT_LAYOUT_VISUALIZE_OPTIONS: {},
}));

vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: () => null,
}));

vi.mock('@/surfaces/learning/learn/studio/ProblemSurfaceBar', () => ({
  ProblemSurfaceBar: ({ actions }: { actions?: ReactNode }) => <header>{actions}</header>,
  HeaderBadge: () => null,
}));

vi.mock('@/surfaces/learning/learn/studio/CodeStudio', () => ({
  CodeStudioProvider: ({ children }: { children: ReactNode }) => children,
}));

const codeContent = vi.hoisted(() => ({ reference: null as string | null }));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({ reference: codeContent.reference }),
}));

const authState = vi.hoisted(() => ({
  value: null as null | {
    userId: string | null;
    isAnonymous: boolean;
    loading?: boolean;
    configured?: boolean;
  },
}));
const openAuthDialog = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authState.value,
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));

vi.mock('@/lib/canvas', () => ({
  computeInputFrameCounts: () => ({}),
  useInputFrameCounts: () => new Map(),
  buildFrameContextValue: () => ({}),
}));

vi.mock('@/content/browse', () => ({
  browseBreadcrumbForItem: () => ({ track: null, category: null }),
}));

vi.mock('@/surfaces/learning/panels/problem/ProblemPanelBody', () => ({
  ProblemPanelBody: () => null,
}));

vi.mock('@/surfaces/learning/panels/problem/overviewColumns', () => ({
  OverviewContentColumn: () => null,
  OverviewProblemColumn: () => null,
}));

vi.mock('@/surfaces/learning/panels/problem/studioSplitLayout', () => ({
  StudioSplitLayout: () => null,
}));

vi.mock('@/surfaces/learning/panels/problem/useOverviewView', () => ({
  useOverviewView: () => ['animate', vi.fn()],
}));

import { ProblemPage } from './ProblemPage';
import { ProblemPageHeader } from './ProblemPageHeader';

describe('ProblemPageHeader save toggle', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    setBookmarks([]);
    document.title = DEFAULT_DOCUMENT_TITLE;
    authState.value = null;
    openAuthDialog.mockReset();
    flagsOff.clear();
  });

  it('drops Save while problem marks are off and Canvas while study canvases are off', () => {
    const canvas = { name: /Open your study canvas/ };
    const on = render(<ProblemPageHeader />);
    expect(screen.getByLabelText('Save problem for later')).toBeTruthy();
    expect(screen.getByRole('link', canvas)).toBeTruthy();
    on.unmount();

    flagsOff.add('problem_marks');
    flagsOff.add('study_canvas');
    render(<ProblemPageHeader />);
    expect(screen.queryByLabelText('Save problem for later')).toBeNull();
    expect(screen.queryByRole('button', { name: /Tag this problem/ })).toBeNull();
    expect(screen.queryByRole('link', canvas)).toBeNull();
  });

  it('toggles the bookmark in the persistence store', () => {
    render(<ProblemPageHeader />);
    const toggle = screen.getByLabelText('Save problem for later');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(toggle);
    expect(bookmarksSnapshot().itemIds).toContain('two-sum');
    const saved = screen.getByLabelText('Remove from saved problems');
    expect(saved.getAttribute('aria-pressed')).toBe('true');
    expect(saved.textContent).toBe('Saved');

    fireEvent.click(saved);
    expect(bookmarksSnapshot().itemIds).not.toContain('two-sum');
    expect(screen.getByLabelText('Save problem for later').textContent).toBe('Save');
  });

  it('shows the save hint via a design tooltip, not a native title=', () => {
    vi.useFakeTimers();
    render(<ProblemPageHeader />);
    const save = screen.getByLabelText('Save problem for later');
    expect(save.getAttribute('title')).toBeNull();
    fireEvent.mouseEnter(save.closest('.design-tooltip')!);
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByRole('tooltip', { hidden: true }).textContent).toBe(
      'Save problem for later',
    );
  });

  it('renders as saved when the problem is already bookmarked', () => {
    setBookmarks(['two-sum']);
    render(<ProblemPageHeader />);
    expect(screen.getByLabelText('Remove from saved problems').getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('saves a problem for a guest without opening sign-in', () => {
    authState.value = { userId: 'guest-1', isAnonymous: true, loading: false, configured: true };
    render(<ProblemPageHeader />);
    fireEvent.click(screen.getByLabelText('Save problem for later'));
    expect(bookmarksSnapshot().itemIds).toContain('two-sum');
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('sets the document title to the problem name and restores it on unmount', () => {
    const { unmount } = render(<ProblemPageHeader />);
    expect(document.title).toBe('Two sum · Studio · LinearBits');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    unmount();
    expect(document.title).toBe(PLATFORM_TITLE);
  });
});

describe('ProblemPage mobile segmented views', () => {
  beforeEach(() => {
    isMobileMock.value = true;
    codeContent.reference = 'def solution(): pass';
  });

  afterEach(() => {
    isMobileMock.value = false;
    codeContent.reference = null;
  });

  it('renders segmented view tabs on mobile screens and switches active views', async () => {
    const mockPlugin = {
      meta: { static: false },
      run: vi.fn(),
      inputs: [{ id: 'default', label: 'Default' }],
    } as any;
    const mockItem = {
      id: 'two-sum',
      title: 'Two sum',
      difficulty: 'medium',
      tags: [],
    } as any;

    render(
      <ProblemPage
        plugin={mockPlugin}
        item={mockItem}
        inputId="default"
        setInputId={vi.fn()}
        customInput={null}
        setCustomInput={vi.fn()}
        frames={[{ id: '1' }, { id: '2' }] as any}
        player={{} as any}
        frame={{} as any}
      />,
    );

    const tablist = await screen.findByRole('tablist', { name: 'Problem views' });
    expect(tablist).toBeTruthy();

    const statementTab = screen.getByRole('tab', { name: 'Statement' });
    const visualizeTab = screen.getByRole('tab', { name: 'Visualize' });
    const codeTab = screen.getByRole('tab', { name: 'Code & Recall' });

    expect(statementTab.getAttribute('aria-selected')).toBe('true');
    expect(visualizeTab.getAttribute('aria-selected')).toBe('false');
    expect(codeTab.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(visualizeTab);
    expect(visualizeTab.getAttribute('aria-selected')).toBe('true');
    expect(statementTab.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(codeTab);
    expect(codeTab.getAttribute('aria-selected')).toBe('true');
    expect(visualizeTab.getAttribute('aria-selected')).toBe('false');
  });

  it('falls back to Statement when the next problem has no tab for the last pick', async () => {
    const mockPlugin = {
      meta: { static: false },
      run: vi.fn(),
      inputs: [{ id: 'default', label: 'Default' }],
    } as any;
    const props = {
      plugin: mockPlugin,
      inputId: 'default',
      setInputId: vi.fn(),
      customInput: null,
      setCustomInput: vi.fn(),
      player: {} as any,
      frame: {} as any,
    };
    const { rerender } = render(
      <ProblemPage
        {...props}
        item={{ id: 'two-sum', title: 'Two sum', difficulty: 'medium', tags: [] } as any}
        frames={[{ id: '1' }, { id: '2' }] as any}
      />,
    );
    fireEvent.click(await screen.findByRole('tab', { name: 'Code & Recall' }));

    // A prefetched switch keeps the page mounted: no board and no source here.
    codeContent.reference = null;
    rerender(
      <ProblemPage
        {...props}
        item={{ id: 'design-lru', title: 'LRU cache', difficulty: 'medium', tags: [] } as any}
        frames={[{ id: '1' }] as any}
      />,
    );

    expect(screen.queryByRole('tab', { name: 'Code & Recall' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Statement' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});
