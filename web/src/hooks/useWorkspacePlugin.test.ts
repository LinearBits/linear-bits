/**
 * @vitest-environment happy-dom
 */
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getLoadedPlugin = vi.fn();
const loadPlugin = vi.fn();
const reloadOnceForStaleChunk = vi.hoisted(() => vi.fn());
const reportCrash = vi.hoisted(() => vi.fn());

vi.mock('@/core/registry', () => ({
  getLoadedPlugin: (...args: unknown[]) => getLoadedPlugin(...args),
  loadPlugin: (...args: unknown[]) => loadPlugin(...args),
}));
vi.mock('@/lib/runtime/staleChunkRecovery', () => ({ reloadOnceForStaleChunk }));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));

import { resetPrefetchPluginForTests, prefetchPlugin } from '@/core/prefetchPlugin';
import { useWorkspacePlugin } from './useWorkspacePlugin';

describe('useWorkspacePlugin', () => {
  beforeEach(() => {
    getLoadedPlugin.mockReset();
    loadPlugin.mockReset();
    reloadOnceForStaleChunk.mockReset();
    reportCrash.mockReset();
    resetPrefetchPluginForTests();
    getLoadedPlugin.mockReturnValue(undefined);
    loadPlugin.mockResolvedValue({ id: 'n-queens', inputs: [] });
    reloadOnceForStaleChunk.mockReturnValue(false);
  });

  it('reports loading until the plugin resolves', async () => {
    const { result } = renderHook(() => useWorkspacePlugin('n-queens'));
    expect(result.current.pluginLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.pluginLoading).toBe(false);
    });
    expect(result.current.plugin).toEqual({ id: 'n-queens', inputs: [] });
  });

  it('uses a prefetched plugin without a loading flash', async () => {
    getLoadedPlugin.mockReturnValue({ id: 'n-queens', inputs: [] });
    prefetchPlugin('n-queens');
    await waitFor(() => {
      expect(getLoadedPlugin).toHaveBeenCalled();
    });

    const { result } = renderHook(() => useWorkspacePlugin('n-queens'));
    expect(result.current.pluginLoading).toBe(false);
    expect(result.current.plugin).toEqual({ id: 'n-queens', inputs: [] });
  });

  it('recovers a stale plugin chunk before reporting a crash', async () => {
    const error = new TypeError(
      'Failed to fetch dynamically imported module: https://linearbits.com/assets/n-queens-12345678.js',
    );
    loadPlugin.mockRejectedValue(error);
    reloadOnceForStaleChunk.mockReturnValue(true);

    const { result } = renderHook(() => useWorkspacePlugin('n-queens'));
    await waitFor(() => expect(reloadOnceForStaleChunk).toHaveBeenCalledWith(error));
    expect(reportCrash).not.toHaveBeenCalled();
    expect(result.current.pluginLoading).toBe(true);
  });

  it('reports a plugin failure when recovery is unavailable', async () => {
    const error = new Error('Registry failed');
    loadPlugin.mockRejectedValue(error);

    const { result } = renderHook(() => useWorkspacePlugin('n-queens'));
    await waitFor(() => expect(result.current.pluginError).toBe('Registry failed'));
    expect(reportCrash).toHaveBeenCalledWith(error, {
      where: 'workspace-plugin-load',
      extra: { pluginId: 'n-queens' },
    });
  });
});
