/**
 * @vitest-environment happy-dom
 */
import { renderHook, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  getDojoDialogState,
  openDojo,
  resetDojoDialogForTests,
} from '@/store/dojo/dojoDialogStore';

/**
 * The workspace appearance seam: `theme` is live React state and `setTheme`
 * is stable and also persists the default — the shape the account menu's
 * Appearance control and the header toggle drive from outside the Dojo.
 */
const ws = vi.hoisted(() => {
  const state: { theme: 'light' | 'dark'; persisted: 'light' | 'dark' } = {
    theme: 'light',
    persisted: 'light',
  };
  const listeners = new Set<() => void>();
  return {
    state,
    getTheme: () => state.theme,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setTheme: vi.fn((theme: 'light' | 'dark') => {
      state.theme = theme;
      state.persisted = theme;
      listeners.forEach((listener) => listener());
    }),
  };
});

vi.mock('@/store/workspace/useWorkspace', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useWorkspaceAppearance: () => ({
      theme: useSyncExternalStore(ws.subscribe, ws.getTheme, ws.getTheme),
      setTheme: ws.setTheme,
    }),
  };
});

vi.mock('@/store/workspace/workspace', () => ({
  applyStoredAppearanceBeforePaint: vi.fn(),
  normalizeTheme: (t: string) => t,
  readStorageDefaults: () => ({ theme: ws.state.persisted }),
}));

import { applyStoredAppearanceBeforePaint } from '@/store/workspace/workspace';
import { resetDojoRouteForTests } from '@/lib/navigation/dojoRoute';
import { DojoShellProvider, resetDojoShellForTests, useDojoShell } from './dojoShell';

let runtime: AppRuntime;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <RuntimeProvider runtime={runtime}>
    <DojoShellProvider>{children}</DojoShellProvider>
  </RuntimeProvider>
);

beforeEach(() => {
  runtime = createAppRuntime();
  resetDojoDialogForTests(runtime);
  resetDojoShellForTests(runtime);
  resetDojoRouteForTests();
  localStorage.clear();
  window.history.replaceState(null, '', '/learn/dojo');
  ws.state.theme = 'light';
  ws.state.persisted = 'light';
  ws.setTheme.mockClear();
});

describe('dojoShell enterDojo / enterVim', () => {
  it('shares prefs between live providers and restores appearance only after the last one', () => {
    vi.mocked(applyStoredAppearanceBeforePaint).mockClear();
    const route = renderHook(() => useDojoShell(), { wrapper });
    const dialog = renderHook(() => useDojoShell(), { wrapper });

    act(() => dialog.result.current.setAccent('rose'));
    expect(route.result.current.accentId).toBe('rose');

    dialog.unmount();
    expect(applyStoredAppearanceBeforePaint).not.toHaveBeenCalled();
    expect(route.result.current.accentId).toBe('rose');

    route.unmount();
    expect(applyStoredAppearanceBeforePaint).toHaveBeenCalledTimes(1);
  });

  it('writes the Vim hash and opens the shared dialog', () => {
    const { result } = renderHook(() => useDojoShell(), { wrapper });

    act(() => {
      result.current.enterDojo('vim', '1');
    });

    expect(location.hash).toBe('#g/vim/1');
    expect(getDojoDialogState(runtime)).toMatchObject({ open: true, gameId: 'vim', levelId: '1' });
  });

  it('switches an open game dialog to Vim without closing it', () => {
    openDojo({ gameId: 'two-pointers' }, runtime);
    expect(getDojoDialogState(runtime).open).toBe(true);

    const { result } = renderHook(() => useDojoShell(), { wrapper });

    act(() => {
      result.current.enterVim();
    });

    expect(location.hash).toBe('#g/vim');
    expect(getDojoDialogState(runtime)).toMatchObject({ open: true, gameId: 'vim' });
  });
});

describe('dojoShell goHome history', () => {
  /** Stands in for the browser's traversal: land on the hub entry, then popstate. */
  function stubTraversal() {
    return vi.spyOn(window.history, 'go').mockImplementation(() => {
      window.history.replaceState(null, '', '/learn/dojo');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  }

  it('goes back to the hub entry instead of stacking a duplicate hub', () => {
    const { result } = renderHook(() => useDojoShell(), { wrapper });
    act(() => result.current.enterDojo('vim', '1'));
    expect((window.history.state as { dojoHubDepth?: number }).dojoHubDepth).toBe(1);
    act(() => result.current.enterDojo('vim', '2'));
    expect((window.history.state as { dojoHubDepth?: number }).dojoHubDepth).toBe(2);

    const go = stubTraversal();
    try {
      act(() => result.current.goHome());
      expect(go).toHaveBeenCalledWith(-2);
      expect(location.hash).toBe('');
      expect(getDojoDialogState(runtime).open).toBe(false);
    } finally {
      go.mockRestore();
    }
  });

  it('goes back once when Close is pressed again before the traversal lands', () => {
    const { result } = renderHook(() => useDojoShell(), { wrapper });
    act(() => result.current.enterDojo('vim', '1'));
    // The browser reports the traversal later, as it does in a real tab.
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => undefined);
    try {
      act(() => result.current.goHome());
      act(() => result.current.goHome());
      expect(go).toHaveBeenCalledTimes(1);
      expect(getDojoDialogState(runtime).open).toBe(true);

      act(() => {
        window.history.replaceState(null, '', '/learn/dojo');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      expect(getDojoDialogState(runtime).open).toBe(false);
    } finally {
      go.mockRestore();
    }
  });

  it('rewrites a deep-linked game in place: there is no hub entry under it', () => {
    window.history.replaceState(null, '', '/learn/dojo#g/vim/1');
    openDojo({ gameId: 'vim', levelId: '1' }, runtime);
    const { result } = renderHook(() => useDojoShell(), { wrapper });
    const go = vi.spyOn(window.history, 'go');
    try {
      act(() => result.current.goHome());
      expect(go).not.toHaveBeenCalled();
      expect(location.hash).toBe('');
      expect(getDojoDialogState(runtime).open).toBe(false);
    } finally {
      go.mockRestore();
    }
  });
});

describe('dojoShell theme against the workspace', () => {
  it('opens a game over the hub in a theme changed outside Dojo, without pushing the old one back', () => {
    const hub = renderHook(() => useDojoShell(), { wrapper });
    expect(hub.result.current.theme).toBe('light');

    // Account menu → Appearance → Dark, while the hub stays mounted.
    act(() => ws.setTheme('dark'));
    ws.setTheme.mockClear();

    const dialog = renderHook(() => useDojoShell(), { wrapper });
    expect(dialog.result.current.theme).toBe('dark');
    expect(hub.result.current.theme).toBe('dark');
    expect(ws.setTheme).not.toHaveBeenCalledWith('light');
    expect(ws.state.persisted).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('keeps an explicit Dojo "system" when the workspace theme changes', () => {
    const hub = renderHook(() => useDojoShell(), { wrapper });
    act(() => hub.result.current.setTheme('system'));

    act(() => ws.setTheme('dark'));
    expect(hub.result.current.theme).toBe('system');
  });

  it('does not reverse its own mount push when the workspace started on another theme', () => {
    // A share link seeds the workspace theme without persisting it.
    ws.state.theme = 'dark';

    const hub = renderHook(() => useDojoShell(), { wrapper });
    expect(hub.result.current.theme).toBe('light');
    expect(ws.state.theme).toBe('light');
    expect(ws.setTheme.mock.calls).toEqual([['light']]);
  });

  it('preserves the active workspace data-theme preset instead of forcing mint-saas', () => {
    document.documentElement.setAttribute('data-theme', 'archival-diorama');
    renderHook(() => useDojoShell(), { wrapper });
    expect(document.documentElement.getAttribute('data-theme')).toBe('archival-diorama');
  });
});
