// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { setLiveCatalog } from '@/content/catalogStore';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { staticCatalog as catalog } from '@/content/staticCatalog';
import { createElement, type ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { clearPluginFrameCache, recordPluginFrames } from '@/lib/canvas/pluginRecordCache';
import { prefetchContentProblemBrief } from '@/platform/api/contentBodyCache';
import {
  recordWorkspaceFrames,
  resolveWorkspaceRuntimeItem,
  useWorkspaceRuntime,
} from '@/hooks/useWorkspaceRuntime';
import { resolveWorkspaceRuntimePluginId } from '@/hooks/workspaceRuntimePluginId';

const useWorkspacePluginMock = vi.hoisted(() => vi.fn());
const useWorkspaceUrlStateMock = vi.hoisted(() =>
  vi.fn((..._args: unknown[]) => ({
    inputId: undefined,
    customInput: undefined,
    setCustomInput: () => undefined,
    selectInput: () => undefined,
  })),
);
const loadPluginRegistryMock = vi.hoisted(() => vi.fn());

vi.mock('@/core/prefetchPlugin', () => ({ loadPluginRegistry: loadPluginRegistryMock }));
vi.mock('@/hooks/useWorkspacePlugin', () => ({
  useWorkspacePlugin: useWorkspacePluginMock,
}));
vi.mock('@/hooks/useWorkspaceUrlState', () => ({
  useWorkspaceUrlState: useWorkspaceUrlStateMock,
}));
vi.mock('@/platform/api/contentBodyCache', () => ({
  prefetchContentProblem: vi.fn(),
  prefetchContentProblemBrief: vi.fn(),
}));
const auth = vi.hoisted(() => ({ loading: false }));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth,
}));

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createTestRuntime();
  auth.loading = false;
  loadPluginRegistryMock.mockReset();
  setLiveCatalog(catalog, 'static', runtime);
  const plugins = new Map<string, object>();
  useWorkspacePluginMock.mockImplementation((pluginId: string | undefined, enabled: boolean) => {
    if (!pluginId || !enabled) return { plugin: null, pluginLoading: false, pluginError: null };
    let plugin = plugins.get(pluginId);
    if (!plugin) {
      plugin = {
        meta: {
          id: pluginId,
          title: pluginId,
          difficulty: 'Easy' as const,
          tags: [],
          summary: pluginId,
        },
        inputs: [{ id: 'sample', label: 'Sample', value: 1 }],
        record: () => [{ move: { type: 'demo', note: pluginId, caption: pluginId }, state: 1 }],
        View: () => null,
      };
      plugins.set(pluginId, plugin);
    }
    return { plugin, pluginLoading: false, pluginError: null };
  });
});

afterEach(() => {
  cleanup();
  clearPluginFrameCache(runtime);
});

describe('resolveWorkspaceRuntimeItem', () => {
  it('returns the requested catalog item when it exists', () => {
    const item = catalog.items.find((candidate) => candidate.pluginId) ?? catalog.items[0]!;
    expect(resolveWorkspaceRuntimeItem(item.id, true, catalog)).toBe(item);
  });

  it('does not substitute unrelated catalog content for an unresolved deep link', () => {
    expect(resolveWorkspaceRuntimeItem('__missing__', true, catalog)).toBeUndefined();
  });

  it('uses a harmless catalog item once an unresolved link returns to browsing', () => {
    expect(resolveWorkspaceRuntimeItem('__missing__', false, catalog)).toBe(catalog.items[0]);
  });
});

describe('resolveWorkspaceRuntimePluginId', () => {
  it('does not load an unrelated fallback plugin while a deep-linked item is unresolved', () => {
    const fallback = catalog.items.find((candidate) => candidate.pluginId) ?? catalog.items[0]!;
    expect(resolveWorkspaceRuntimePluginId(fallback, 'backtracking-pruning')).toBeUndefined();
  });

  it('uses the requested item plugin or a registered animation variant it owns', () => {
    const item = catalog.items.find((candidate) => candidate.pluginId === 'binary-search')!;
    expect(resolveWorkspaceRuntimePluginId(item, item.id)).toBe(item.pluginId);
    expect(resolveWorkspaceRuntimePluginId(item, item.id, 'binary-search')).toBe('binary-search');
    expect(resolveWorkspaceRuntimePluginId(item, item.id, 'binary-search-recursive')).toBe(
      'binary-search-recursive',
    );
  });

  it('falls back to the item default for unknown or foreign animation ids', () => {
    const item = catalog.items.find((candidate) => candidate.pluginId === 'binary-search')!;
    expect(resolveWorkspaceRuntimePluginId(item, item.id, 'alternate-animation')).toBe(
      item.pluginId,
    );
    expect(resolveWorkspaceRuntimePluginId(item, item.id, 'two-sum')).toBe(item.pluginId);
  });
});

describe('useWorkspaceRuntime variant resolution', () => {
  it('prefetches the problem brief with the resolved problemContentIdForItem key', () => {
    vi.mocked(prefetchContentProblemBrief).mockClear();
    const item = catalog.items.find(
      (candidate) => candidate.kind === 'problem' && candidate.pluginId,
    )!;
    renderHook(() => useWorkspaceRuntime(item.id), { wrapper });
    expect(prefetchContentProblemBrief).toHaveBeenCalledWith(
      problemContentIdForItem(item),
      item.id,
    );
  });

  it('does not prefetch the problem brief while auth is still resolving', () => {
    auth.loading = true;
    vi.mocked(prefetchContentProblemBrief).mockClear();
    const item = catalog.items.find(
      (candidate) => candidate.kind === 'problem' && candidate.pluginId,
    )!;
    const view = renderHook(() => useWorkspaceRuntime(item.id), { wrapper });
    expect(prefetchContentProblemBrief).not.toHaveBeenCalled();

    auth.loading = false;
    view.rerender();
    expect(prefetchContentProblemBrief).toHaveBeenCalledTimes(1);
  });

  it('does not load the animation registry for an unresolved workspace', () => {
    renderHook(() => useWorkspaceRuntime('__missing__'), { wrapper });
    expect(loadPluginRegistryMock).not.toHaveBeenCalled();
  });

  it('keeps an empty player sequence stable while the runtime is disabled', () => {
    const { result, rerender } = renderHook(
      () => useWorkspaceRuntime('__missing__', undefined, false),
      { wrapper },
    );
    const emptyFrames = result.current.frames;
    rerender();
    expect(result.current.frames).toBe(emptyFrames);
    expect(result.current.player.index).toBe(0);
  });

  it('releases recorded frames on browse and clears cached frames on unmount', async () => {
    const item = catalog.items.find((candidate) => candidate.pluginId === 'binary-search')!;
    const { result, rerender, unmount } = renderHook(
      ({ focused }) => useWorkspaceRuntime(item.id, undefined, focused),
      { initialProps: { focused: true }, wrapper },
    );

    await waitFor(() => expect(result.current.frames).toHaveLength(1));
    const plugin = result.current.plugin!;
    const record = vi.spyOn(plugin, 'record');
    recordPluginFrames(plugin, 1, runtime);
    expect(record).not.toHaveBeenCalled();

    rerender({ focused: false });
    expect(result.current.frames).toHaveLength(0);
    recordPluginFrames(plugin, 1, runtime);
    expect(record).toHaveBeenCalledTimes(1);

    rerender({ focused: true });
    await waitFor(() => expect(result.current.frames).toHaveLength(1));
    unmount();
    recordPluginFrames(plugin, 1, runtime);
    expect(record).toHaveBeenCalledTimes(2);
    clearPluginFrameCache(runtime);
  });

  it('keeps a deep-linked animation in the share URL while its lookup resolves', async () => {
    const item = catalog.items.find((candidate) => candidate.pluginId === 'binary-search')!;
    useWorkspaceUrlStateMock.mockClear();
    const { rerender } = renderHook(
      ({ animationId }) => useWorkspaceRuntime(item.id, animationId),
      { initialProps: { animationId: 'binary-search-recursive' }, wrapper },
    );
    expect(useWorkspaceUrlStateMock.mock.calls[0]?.[2]).toBe('binary-search-recursive');
    await waitFor(() =>
      expect(useWorkspaceUrlStateMock.mock.lastCall?.[2]).toBe('binary-search-recursive'),
    );

    rerender({ animationId: 'alternate-animation' });
    await waitFor(() =>
      expect(useWorkspacePluginMock).toHaveBeenLastCalledWith('binary-search', true),
    );
    expect(useWorkspaceUrlStateMock.mock.lastCall?.[2]).toBeUndefined();
  });

  it('still opens a deep-linked animation after the catalog is replaced', async () => {
    const item = catalog.items.find((candidate) => candidate.pluginId === 'binary-search')!;
    const { result } = renderHook(() => useWorkspaceRuntime(item.id, 'binary-search-recursive'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.pluginLoading).toBe(false));
    const copies = catalog.items.map((entry) => ({ ...entry }));
    act(() =>
      setLiveCatalog(
        { ...catalog, items: copies, getItem: (id) => copies.find((entry) => entry.id === id) },
        'static',
        runtime,
      ),
    );
    expect(result.current.item).not.toBe(item);
    expect(result.current.pluginLoading).toBe(false);
  });

  it('does not load the prior plugin while an item or animation lookup resolves', async () => {
    const item = catalog.items.find((candidate) => candidate.pluginId === 'binary-search')!;
    const nextItem = catalog.items.find(
      (candidate) => candidate.pluginId && candidate.pluginId !== item.pluginId,
    )!;
    const { rerender } = renderHook(
      ({ itemId, animationId }) => useWorkspaceRuntime(itemId, animationId),
      { initialProps: { itemId: item.id, animationId: 'binary-search-recursive' }, wrapper },
    );

    await waitFor(() =>
      expect(useWorkspacePluginMock).toHaveBeenLastCalledWith('binary-search-recursive', true),
    );
    useWorkspacePluginMock.mockClear();

    rerender({ itemId: item.id, animationId: 'alternate-animation' });

    expect(useWorkspacePluginMock.mock.calls).not.toContainEqual(['binary-search-recursive', true]);
    await waitFor(() =>
      expect(useWorkspacePluginMock).toHaveBeenLastCalledWith('binary-search', true),
    );

    useWorkspacePluginMock.mockClear();
    rerender({ itemId: nextItem.id, animationId: 'alternate-animation' });

    expect(useWorkspacePluginMock.mock.calls).not.toContainEqual(['binary-search', true]);
    await waitFor(() =>
      expect(useWorkspacePluginMock).toHaveBeenLastCalledWith(nextItem.pluginId, true),
    );
  });
});

describe('recordWorkspaceFrames', () => {
  const plugin = {
    meta: {
      id: 'demo',
      title: 'Demo',
      difficulty: 'Easy' as const,
      tags: [],
      summary: 'Demo',
    },
    inputs: [{ id: 'sample', label: 'Sample', value: 1 }],
    record: (input: number) => [
      { move: { type: 'demo', note: `${input}`, caption: 'Demo frame' }, state: input },
    ],
    View: () => null,
  };

  it('records frames through a plugin', () => {
    expect(recordWorkspaceFrames(plugin, 3)).toEqual({
      frames: [{ move: { type: 'demo', note: '3', caption: 'Demo frame' }, state: 3 }],
      runtimeError: null,
    });
  });

  it('returns an empty frame set while plugins are unavailable', () => {
    expect(recordWorkspaceFrames(null, 3)).toEqual({ frames: [], runtimeError: null });
    expect(recordWorkspaceFrames(plugin, null)).toEqual({ frames: [], runtimeError: null });
  });

  it('records static plugins even when the selected input value is null', () => {
    const staticPlugin = {
      ...plugin,
      meta: { ...plugin.meta, static: true },
      inputs: [{ id: 'design', label: 'Design', value: null }],
      record: () => [
        { move: { type: 'DESIGN', note: 'Demo', caption: 'Static frame' }, state: {} },
      ],
    };

    expect(recordWorkspaceFrames(staticPlugin, null)).toEqual({
      frames: [{ move: { type: 'DESIGN', note: 'Demo', caption: 'Static frame' }, state: {} }],
      runtimeError: null,
    });
  });

  it('captures recorder failures without throwing', () => {
    const result = recordWorkspaceFrames(
      {
        ...plugin,
        record: () => {
          throw new Error('bad input');
        },
      },
      3,
    );
    expect(result).toEqual({ frames: [], runtimeError: 'bad input' });
  });

  it('reports invalid recorder output as a runtime error', () => {
    expect(recordWorkspaceFrames({ ...plugin, record: () => [] }, 3)).toEqual({
      frames: [],
      runtimeError: 'The preview did not return any frames.',
    });
    expect(recordWorkspaceFrames({ ...plugin, record: () => null as never }, 3)).toEqual({
      frames: [],
      runtimeError: expect.stringMatching(/record\(\) must return an array of frames, got null/),
    });
  });
});
