// @vitest-environment happy-dom

import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { useWorkspaceRuntime } from '@/hooks/useWorkspaceRuntime';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

const useWorkspacePluginMock = vi.hoisted(() => vi.fn());

vi.mock('@/core/usePlayer', () => ({ usePlayer: () => ({ index: 0 }) }));
vi.mock('@/hooks/useWorkspacePlugin', () => ({
  useWorkspacePlugin: useWorkspacePluginMock,
}));
vi.mock('@/hooks/useWorkspaceUrlState', () => ({
  useWorkspaceUrlState: () => ({
    inputId: undefined,
    customInput: undefined,
    setCustomInput: vi.fn(),
    selectInput: vi.fn(),
  }),
}));
vi.mock('@/platform/api/contentBodyCache', () => ({
  prefetchContentProblem: vi.fn(),
  prefetchContentProblemBrief: vi.fn(),
}));
vi.mock('@/hooks/workspaceRuntimePluginId', () => {
  throw new Error('variant resolver chunk unavailable');
});

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createTestRuntime();
  setLiveCatalog(staticCatalog, 'static', runtime);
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

afterEach(() => cleanup());

describe('useWorkspaceRuntime variant import failure', () => {
  it('falls back to the item plugin without remaining pending or rejecting globally', async () => {
    const item = staticCatalog.items.find((candidate) => candidate.pluginId === 'binary-search')!;
    const unhandledRejection = vi.fn();
    window.addEventListener('unhandledrejection', unhandledRejection);

    try {
      const { result } = renderHook(() => useWorkspaceRuntime(item.id, 'binary-search-recursive'), {
        wrapper,
      });
      expect(result.current.pluginLoading).toBe(true);

      await waitFor(() => {
        expect(useWorkspacePluginMock).toHaveBeenLastCalledWith('binary-search', true);
        expect(result.current.pluginLoading).toBe(false);
      });
      await Promise.resolve();
      expect(unhandledRejection).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('unhandledrejection', unhandledRejection);
    }
  });
});
