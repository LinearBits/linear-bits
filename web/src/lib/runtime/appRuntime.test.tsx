// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { onlineManager } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createRuntimeToken } from './appRuntimeTypes';
import { createAppRuntime, createTestRuntime } from './createAppRuntime';
import { currentAppRuntime, installAppRuntime } from './currentAppRuntime';
import { RuntimeProvider, useAppRuntime } from './RuntimeContext';

describe('AppRuntime', () => {
  it('lazily creates and isolates services per runtime instance', () => {
    const token = createRuntimeToken<{ count: number }>('counter');
    const a = createAppRuntime();
    const b = createAppRuntime();

    const first = a.get(token, () => ({ count: 1 }));
    first.count = 42;
    const second = a.get(token, () => ({ count: 2 }));
    const other = b.get(token, () => ({ count: 3 }));

    expect(second).toBe(first);
    expect(second.count).toBe(42);
    expect(other).not.toBe(first);
    expect(other.count).toBe(3);
  });

  it('notifies account reset and refresh listeners and clears query cache on reset', () => {
    const runtime = createTestRuntime();
    const onReset = vi.fn();
    const onRefresh = vi.fn();
    const unsubReset = runtime.onAccountReset(onReset);
    const unsubRefresh = runtime.onAccountRefresh(onRefresh);

    runtime.queryClient.setQueryData(['acct-1', 'profile'], { name: 'Ada' });
    runtime.refreshAccountState();
    expect(onRefresh).toHaveBeenCalledTimes(1);

    runtime.resetAccountState();
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(runtime.queryClient.getQueryData(['acct-1', 'profile'])).toBeUndefined();

    unsubReset();
    unsubRefresh();
    runtime.resetAccountState();
    runtime.refreshAccountState();
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('clears services and listeners on dispose', () => {
    const token = createRuntimeToken<{ id: number }>('svc');
    let nextId = 1;
    const runtime = createTestRuntime();
    const onReset = vi.fn();
    runtime.onAccountReset(onReset);

    const a = runtime.get(token, () => ({ id: nextId++ }));
    runtime.dispose();
    const b = runtime.get(token, () => ({ id: nextId++ }));
    runtime.resetAccountState();

    expect(b).not.toBe(a);
    expect(b.id).toBe(2);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('provides runtime through RuntimeProvider and gives a standalone render the tab’s runtime', () => {
    const token = createRuntimeToken<{ label: string }>('label');
    const provided = createTestRuntime();
    provided.get(token, () => ({ label: 'provided' }));

    function Probe() {
      const rt = useAppRuntime();
      return <span>{rt.get(token, () => ({ label: 'standalone' })).label}</span>;
    }

    const { rerender } = render(
      <RuntimeProvider runtime={provided}>
        <Probe />
      </RuntimeProvider>,
    );
    expect(screen.getByText('provided')).toBeTruthy();

    expect(currentAppRuntime()).toBe(provided);
    installAppRuntime(createTestRuntime());
    rerender(<Probe />);
    expect(screen.getByText('standalone')).toBeTruthy();
  });

  it('runs reads and writes with no connection instead of leaving them loading', async () => {
    onlineManager.setOnline(false);
    try {
      const { queryClient } = createTestRuntime();
      const read = queryClient.fetchQuery({ queryKey: ['device'], queryFn: async () => 'kept' });
      await expect(read).resolves.toBe('kept');
      const write = queryClient
        .getMutationCache()
        .build(queryClient, { mutationFn: async () => Promise.reject(new Error('no server')) });
      await expect(write.execute(undefined)).rejects.toThrow('no server');
    } finally {
      onlineManager.setOnline(true);
    }
  });
});
