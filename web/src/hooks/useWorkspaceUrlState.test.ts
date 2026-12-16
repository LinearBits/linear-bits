/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { shareStateFromSearchParams, type ShareState } from '@/store/navigation/shareState';
import { getLiveCatalog, setLiveCatalog } from '@/content/catalogStore';
import type { Catalog } from '@/content/catalog';
import { DEFAULT_THEME, DEFAULT_THEME_PRESET } from '@/styles/themes/themePresets';
import { useWorkspaceUrlState } from './useWorkspaceUrlState';

const loadProjectFromUrlMock = vi.fn<
  () => { share: { mode: string; focus: string }; nodes: never[]; edges: never[] } | null
>(() => ({
  share: { mode: 'visualize', focus: 'canvas' },
  nodes: [],
  edges: [],
}));
vi.mock('@/store/project-state', () => ({
  loadProjectFromUrl: () => loadProjectFromUrlMock(),
}));

const pushToastMock = vi.fn();
vi.mock('@linearbits/shared/ui/toast', () => ({
  useToast: () => ({ push: pushToastMock }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: vi.fn(),
  useWorkspaceAppearance: vi.fn(),
  useWorkspaceChrome: vi.fn(),
  useWorkspaceCanvasProject: vi.fn(),
  normalizeThemePreset: (v: string) => v,
}));

import {
  useWorkspaceNavigation,
  useWorkspaceAppearance,
  useWorkspaceChrome,
  useWorkspaceCanvasProject,
} from '@/store/workspace';

const mockUseWorkspaceNavigation = vi.mocked(useWorkspaceNavigation);
const mockUseWorkspaceAppearance = vi.mocked(useWorkspaceAppearance);
const mockUseWorkspaceChrome = vi.mocked(useWorkspaceChrome);
const mockUseWorkspaceCanvasProject = vi.mocked(useWorkspaceCanvasProject);

type WorkspaceMocks = {
  openProblem?: ReturnType<typeof vi.fn>;
  enterCanvas?: ReturnType<typeof vi.fn>;
  setMode?: ReturnType<typeof vi.fn>;
  setTheme?: ReturnType<typeof vi.fn>;
  setPalette?: ReturnType<typeof vi.fn>;
  setThemePreset?: ReturnType<typeof vi.fn>;
  setDir?: ReturnType<typeof vi.fn>;
  canvasProject?: { applyProjectState: (project: unknown) => void } | null;
  mode?: string;
  route?: string;
  theme?: string;
  palette?: string;
  themePreset?: string;
  dir?: string;
  problemFocused?: boolean;
  hubPage?: string;
  activeTrackId?: string | null;
  activeCategoryId?: string | null;
  activeItemId?: string;
};

function mockWorkspace(overrides: WorkspaceMocks = {}) {
  mockUseWorkspaceNavigation.mockReturnValue({
    openProblem: overrides.openProblem ?? vi.fn(),
    enterCanvas: overrides.enterCanvas ?? vi.fn(),
    setMode: overrides.setMode ?? vi.fn(),
    mode: overrides.mode ?? 'visualize',
    route: overrides.route ?? 'workspace',
    problemFocused: overrides.problemFocused ?? false,
    hubPage: overrides.hubPage ?? 'gallery',
    activeTrackId: overrides.activeTrackId ?? null,
    activeCategoryId: overrides.activeCategoryId ?? null,
    activeItemId: overrides.activeItemId ?? '',
  } as unknown as ReturnType<typeof useWorkspaceNavigation>);

  mockUseWorkspaceAppearance.mockReturnValue({
    setTheme: overrides.setTheme ?? vi.fn(),
    setPalette: overrides.setPalette ?? vi.fn(),
    setThemePreset: overrides.setThemePreset ?? vi.fn(),
    theme: overrides.theme ?? 'dark',
    palette: overrides.palette ?? 'default',
    themePreset: overrides.themePreset ?? 'aurora',
  } as unknown as ReturnType<typeof useWorkspaceAppearance>);

  mockUseWorkspaceChrome.mockReturnValue({
    setDir: overrides.setDir ?? vi.fn(),
    dir: overrides.dir ?? 'LR',
  } as unknown as ReturnType<typeof useWorkspaceChrome>);

  mockUseWorkspaceCanvasProject.mockReturnValue(
    (overrides.canvasProject ?? null) as ReturnType<typeof useWorkspaceCanvasProject>,
  );
}

function setShareQuery(state: ShareState) {
  const params = new URLSearchParams();
  if (state.room) params.set('room', state.room);
  if (state.sessionKind) params.set('sessionKind', state.sessionKind);
  if (state.guestToken) params.set('guestToken', state.guestToken);
  if (state.mode) params.set('mode', state.mode);
  if (state.focus) params.set('focus', state.focus);
  if (state.item) params.set('item', state.item);
  if (state.tab) params.set('tab', state.tab);
  if (state.drill) params.set('drill', state.drill);
  if (state.coach) params.set('coach', state.coach);
  const qs = params.toString();
  history.replaceState(null, '', `/learn/studio${qs ? `?${qs}` : ''}`);
}

function readWrittenShare(): ShareState | null {
  return shareStateFromSearchParams(location.search);
}

describe('useWorkspaceUrlState share rewriting', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/learn/studio');
  });

  it('preserves room/sessionKind and migrates query guestToken into the hash', () => {
    setShareQuery({
      mode: 'visualize',
      focus: 'canvas',
      room: 'ROOM1234',
      sessionKind: 'interview',
      guestToken: 'tok_abc',
    });
    mockWorkspace({ mode: 'visualize' });
    renderHook(() => useWorkspaceUrlState(undefined, ''));

    const share = readWrittenShare();
    expect(share?.room).toBe('ROOM1234');
    expect(share?.sessionKind).toBe('interview');
    expect(share && 'guestToken' in share).toBe(false);
    expect(location.search).not.toContain('guestToken');
    expect(location.hash).toBe('#guestToken=tok_abc');
  });

  it('writes variant=interview for the standalone canvas', () => {
    setShareQuery({ mode: 'visualize', focus: 'canvas' });
    mockWorkspace({ mode: 'visualize' });
    renderHook(() => useWorkspaceUrlState(undefined, ''));

    const share = readWrittenShare();
    expect(share?.focus).toBe('canvas');
    expect(share?.variant).toBe('interview');
    expect(location.search).toContain('mode=visualize');
    expect(location.hash).toBe('');
  });

  it('keeps room and omits guestToken/variant on the problem-focused path', () => {
    setShareQuery({
      item: 'two-sum',
      mode: 'learn',
      focus: 'problem',
      room: 'ROOM1234',
      guestToken: 'tok_abc',
    });
    mockWorkspace({ mode: 'learn', problemFocused: true });
    renderHook(() => useWorkspaceUrlState(undefined, 'two-sum'));

    const share = readWrittenShare();
    expect(share?.item).toBe('two-sum');
    expect(share && 'guestToken' in share).toBe(false);
    expect(share?.room).toBe('ROOM1234');
    expect(share && 'variant' in share).toBe(false);
    expect(location.search).toContain('item=two-sum');
    expect(location.search).not.toContain('focus=');
    expect(location.search).not.toContain('guestToken');
  });

  it('writes animation id for problem-focused state', () => {
    mockWorkspace({ mode: 'learn', problemFocused: true });
    renderHook(() => useWorkspaceUrlState(undefined, 'two-sum', 'alt-viz'));

    const share = readWrittenShare();
    expect(share?.animation).toBe('alt-viz');
  });

  it('writes browse page, track, and category in query params', () => {
    mockWorkspace({
      mode: 'learn',
      problemFocused: false,
      hubPage: 'gallery',
      activeTrackId: 'interview-prep' as never,
      activeCategoryId: 'sorting',
    });
    renderHook(() => useWorkspaceUrlState(undefined, ''));

    const share = readWrittenShare();
    expect(share?.page).toBe('gallery');
    expect(share?.trackId).toBe('interview-prep');
    expect(share?.categoryId).toBe('sorting');
  });

  it('does not duplicate canonical hub routes in share query state', () => {
    mockWorkspace({
      route: 'plans',
      mode: 'learn',
      problemFocused: false,
      hubPage: 'plans',
      activeTrackId: 'algorithms' as never,
      activeCategoryId: 'sorting',
    });
    renderHook(() => useWorkspaceUrlState(undefined, ''));

    const share = readWrittenShare();
    expect(share?.page).toBeUndefined();
    expect(share?.trackId).toBeUndefined();
    expect(share?.categoryId).toBeUndefined();
  });

  it('drops studio tab and drill when the focused item changes', () => {
    setShareQuery({
      item: 'two-sum',
      mode: 'learn',
      focus: 'problem',
      tab: 'run',
      drill: 'type',
    });
    mockWorkspace({ mode: 'learn', problemFocused: true, activeItemId: 'two-sum' });
    const { rerender } = renderHook(({ itemId }) => useWorkspaceUrlState(undefined, itemId), {
      initialProps: { itemId: 'two-sum' },
    });

    mockWorkspace({ mode: 'learn', problemFocused: true, activeItemId: 'prep-arrays-two-sum' });
    rerender({ itemId: 'prep-arrays-two-sum' });

    const share = readWrittenShare();
    expect(share?.item).toBe('prep-arrays-two-sum');
    expect(share?.tab).toBeUndefined();
    expect(share?.drill).toBeUndefined();
  });

  it('does not carry a leftover room onto the library URL', () => {
    setShareQuery({
      page: 'gallery',
      room: 'ROOM1234',
      sessionKind: 'collab',
    });
    mockWorkspace({
      mode: 'learn',
      problemFocused: false,
      hubPage: 'gallery',
      route: 'workspace',
    });
    renderHook(() => useWorkspaceUrlState(undefined, ''));

    const share = readWrittenShare();
    expect(share?.page).toBe('gallery');
    expect(share?.room).toBeUndefined();
    expect(share?.sessionKind).toBeUndefined();
  });

  it('preserves tab across problem rewrites', () => {
    setShareQuery({
      item: 'two-sum',
      mode: 'learn',
      focus: 'problem',
      tab: 'build',
    });
    mockWorkspace({ mode: 'learn', problemFocused: true });
    renderHook(() => useWorkspaceUrlState(undefined, 'two-sum'));

    const share = readWrittenShare();
    expect(share?.tab).toBe('build');
  });

  it('preserves the Run guided-typing feature across problem rewrites', () => {
    setShareQuery({
      item: 'two-sum',
      mode: 'learn',
      focus: 'problem',
      tab: 'run',
      drill: 'type',
    });
    mockWorkspace({ mode: 'learn', problemFocused: true });
    renderHook(() => useWorkspaceUrlState(undefined, 'two-sum'));

    const share = readWrittenShare();
    expect(share?.tab).toBe('run');
    expect(share?.drill).toBe('type');
  });

  it('omits default appearance params and first sample input from the URL', () => {
    mockWorkspace({
      mode: 'learn',
      problemFocused: true,
      theme: DEFAULT_THEME,
      palette: 'default',
      themePreset: DEFAULT_THEME_PRESET,
      dir: 'LR',
    });
    const plugin = {
      meta: { number: '1.6' },
      inputs: [{ id: 'dm1', value: {} }],
    } as never;
    renderHook(() => useWorkspaceUrlState(plugin, 'prep-arrays-find-duplicate-and-missing'));

    expect(location.search).toBe('?item=prep-arrays-find-duplicate-and-missing');
  });

  it('keeps an explicit light theme in shared links', () => {
    mockWorkspace({ mode: 'learn', problemFocused: true, theme: 'light' });
    renderHook(() => useWorkspaceUrlState(undefined, 'prep-arrays-two-sum'));

    expect(readWrittenShare()?.theme).toBe('light');
  });
});

describe('useWorkspaceUrlState sample selection', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/learn/studio');
  });

  it("does not carry the last problem's sample onto the next one while it loads", () => {
    mockWorkspace({ mode: 'learn', problemFocused: true });
    const pluginX = {
      meta: {},
      inputs: [
        { id: 'g1', value: 1 },
        { id: 'g2', value: 2 },
      ],
    } as never;
    const pluginY = {
      meta: {},
      inputs: [
        { id: 'g1', value: 3 },
        { id: 'g2', value: 4 },
      ],
    } as never;
    const { result, rerender } = renderHook(
      ({ plugin, item }: { plugin: unknown; item: string }) =>
        useWorkspaceUrlState(plugin as never, item),
      { initialProps: { plugin: pluginX as unknown, item: 'problem-x' } },
    );
    act(() => result.current.selectInput('g2'));
    expect(readWrittenShare()?.input).toBe('g2');

    rerender({ plugin: undefined, item: 'problem-y' });
    expect(readWrittenShare()?.item).toBe('problem-y');
    expect(readWrittenShare()?.input).toBeUndefined();

    rerender({ plugin: pluginY, item: 'problem-y' });
    expect(result.current.inputId).toBe('g1');
  });
});

describe('useWorkspaceUrlState project hydration', () => {
  // Hydration only opens a shared item the catalog knows, and the boot catalog is empty.
  const knownItems = new Set(['prep-arrays-two-sum', 'go-tiny-program-shape-output']);
  let realCatalog: Catalog;

  beforeEach(() => {
    vi.useFakeTimers();
    realCatalog = getLiveCatalog();
    setLiveCatalog({
      ...realCatalog,
      getItem: (id: string) => (knownItems.has(id) ? ({ id } as never) : undefined),
    });
    loadProjectFromUrlMock.mockReturnValue({
      share: { mode: 'visualize', focus: 'canvas' },
      nodes: [],
      edges: [],
    });
    pushToastMock.mockClear();
  });
  afterEach(() => {
    setLiveCatalog(realCatalog);
    vi.useRealTimers();
  });

  it('applies the shared project even when hydration moves the active item', async () => {
    history.replaceState(null, '', '/learn/studio?state=abc');
    const applyProjectState = vi.fn();
    mockWorkspace({ mode: 'visualize', canvasProject: { applyProjectState } });

    const { rerender } = renderHook(({ itemId }) => useWorkspaceUrlState(undefined, itemId), {
      initialProps: { itemId: '' },
    });

    // Let the dynamic project-state import resolve and schedule the apply.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // Opening the shared problem moves activeItemId, which re-runs the hydration
    // effect and cancels the pending apply.
    rerender({ itemId: 'two-sum' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(applyProjectState).toHaveBeenCalledTimes(1);
    // The snapshot link must survive the rewrite so a refresh reopens the board.
    expect(location.search).toContain('state=abc');
  });

  it('yields to a problem the learner opened before the snapshot resolved', async () => {
    history.replaceState(null, '', '/learn/studio?item=go-tiny-program-shape-output&state=abc');
    const openProblem = vi.fn();
    const enterCanvas = vi.fn();
    const applyProjectState = vi.fn();
    loadProjectFromUrlMock.mockReturnValue({
      share: { mode: 'learn', focus: 'problem', item: 'prep-arrays-two-sum' } as never,
      nodes: [],
      edges: [],
    });
    mockWorkspace({
      mode: 'learn',
      problemFocused: true,
      activeItemId: 'go-tiny-program-shape-output',
      canvasProject: { applyProjectState },
      openProblem,
      enterCanvas,
    });

    renderHook(() => useWorkspaceUrlState(undefined, 'go-tiny-program-shape-output'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(openProblem).not.toHaveBeenCalled();
    expect(enterCanvas).not.toHaveBeenCalled();
    expect(applyProjectState).not.toHaveBeenCalled();
    // Dropping the stalled hydration must not freeze the URL writer.
    expect(location.search).toContain('item=go-tiny-program-shape-output');
  });

  it('does not hydrate a snapshot onto My Learning', async () => {
    history.replaceState(null, '', '/learn?state=abc');
    const openProblem = vi.fn();
    loadProjectFromUrlMock.mockReturnValue({
      share: { mode: 'learn', focus: 'problem', item: 'prep-arrays-two-sum' } as never,
      nodes: [],
      edges: [],
    });
    mockWorkspace({ mode: 'learn', problemFocused: false, route: 'learn', openProblem });

    renderHook(() => useWorkspaceUrlState(undefined, ''));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(openProblem).not.toHaveBeenCalled();
  });

  it('still opens the shared problem when nothing else claimed the workspace', async () => {
    history.replaceState(null, '', '/learn/studio?state=abc');
    const openProblem = vi.fn();
    loadProjectFromUrlMock.mockReturnValue({
      share: { mode: 'learn', focus: 'problem', item: 'prep-arrays-two-sum' } as never,
      nodes: [],
      edges: [],
    });
    mockWorkspace({ mode: 'learn', problemFocused: false, openProblem });

    renderHook(() => useWorkspaceUrlState(undefined, ''));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(openProblem).toHaveBeenCalledWith('prep-arrays-two-sum');
  });

  it('surfaces a toast instead of silently failing on a corrupted ?state= link', async () => {
    history.replaceState(null, '', '/learn/studio?state=garbled');
    loadProjectFromUrlMock.mockReturnValue(null);
    mockWorkspace({ mode: 'visualize' });

    renderHook(() => useWorkspaceUrlState(undefined, ''));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(pushToastMock).toHaveBeenCalledWith(expect.stringContaining("Couldn't open"), 'bad');
  });
});
