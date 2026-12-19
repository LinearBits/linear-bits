// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { openOverlay } from '@/lib/navigation/overlayRoute';
import {
  WorkspaceProvider,
  useWorkspaceChrome,
  useWorkspaceDir,
  useWorkspaceNavigation,
  useWorkspaceIsMobile,
  useWorkspacePresent,
  useWorkspaceRightOpen,
  useWorkspaceFocusCanvas,
  useWorkspaceSidePanelTab,
  useWorkspaceTheme,
  useWorkspaceDensity,
  useWorkspacePalette,
  useWorkspaceTweaks,
} from './index';

function wrapper({ children }: { children: ReactNode }) {
  return <WorkspaceProvider>{children}</WorkspaceProvider>;
}

describe('useWorkspace granular selectors', () => {
  it('reads default layout and chrome slices without error', () => {
    const dir = renderHook(() => useWorkspaceDir(), { wrapper });
    expect(['LR', 'TB']).toContain(dir.result.current);

    const isMobile = renderHook(() => useWorkspaceIsMobile(), { wrapper });
    expect(typeof isMobile.result.current).toBe('boolean');

    const present = renderHook(() => useWorkspacePresent(), { wrapper });
    expect(present.result.current).toBe(false);

    const rightOpen = renderHook(() => useWorkspaceRightOpen(), { wrapper });
    expect(rightOpen.result.current).toBe(false);

    const focusCanvas = renderHook(() => useWorkspaceFocusCanvas(), { wrapper });
    expect(focusCanvas.result.current).toBe(false);

    const sidePanelTab = renderHook(() => useWorkspaceSidePanelTab(), { wrapper });
    expect(sidePanelTab.result.current).toBeNull();
  });

  it('reads appearance slices without error', () => {
    const theme = renderHook(() => useWorkspaceTheme(), { wrapper });
    expect(['dark', 'light']).toContain(theme.result.current);

    const density = renderHook(() => useWorkspaceDensity(), { wrapper });
    expect(['comfortable', 'compact']).toContain(density.result.current);

    const palette = renderHook(() => useWorkspacePalette(), { wrapper });
    expect(['default', 'cb']).toContain(palette.result.current);

    const tweaks = renderHook(() => useWorkspaceTweaks(), { wrapper });
    expect(tweaks.result.current).toBeDefined();
    expect(typeof tweaks.result.current).toBe('object');
  });

  it('keeps the settings dialog and its tab in the URL', () => {
    window.history.replaceState(null, '', '/learn/studio');
    const chrome = renderHook(() => useWorkspaceChrome(), { wrapper });
    act(() => chrome.result.current.openSettings('profile'));
    expect(location.search).toBe('?settings=profile');
    expect(chrome.result.current.settingsOpen).toBe(true);
    expect(chrome.result.current.settingsTab).toBe('profile');

    act(() => chrome.result.current.setSettingsTab('appearance'));
    expect(location.search).toBe('?settings=appearance');
    chrome.unmount();

    const reloaded = renderHook(() => useWorkspaceChrome(), { wrapper });
    expect(reloaded.result.current.settingsOpen).toBe(true);
    expect(reloaded.result.current.settingsTab).toBe('appearance');
    act(() => reloaded.result.current.setSettingsOpen(false));
    expect(location.search).toBe('');
    expect(reloaded.result.current.settingsOpen).toBe(false);
  });
});

describe('learner navigation history', () => {
  it('enters a My Learning tab in one entry, and a redirect shim replaces itself', () => {
    window.history.replaceState(null, '', '/learn/memory/rooms');
    const nav = renderHook(() => useWorkspaceNavigation(), { wrapper });
    const depth = window.history.length;

    act(() => nav.result.current.enterCalendly());
    expect(`${location.pathname}${location.hash}`).toBe('/interviews/scheduling');
    expect(window.history.length).toBe(depth + 1);

    window.history.replaceState(null, '', '/interviews');
    act(() => nav.result.current.enterLearn('collaboration', { replace: true }));
    expect(`${location.pathname}${location.hash}`).toBe('/interviews');
    expect(window.history.length).toBe(depth + 1);
  });

  it('lets Back close an overlay in place, then cross pages with a route resync', async () => {
    window.history.replaceState(null, '', '/learn/memory/rooms');
    const nav = renderHook(() => useWorkspaceNavigation(), { wrapper });
    const problemsRoute = nav.result.current.route;

    act(() => nav.result.current.navigateToAppUrl('/learn/plans'));
    const plansRoute = nav.result.current.route;
    expect(plansRoute).not.toBe(problemsRoute);
    act(() => openOverlay('similar', 'two-sum'));
    // The page under the overlay walks its own hash without a route render.
    act(() => replaceAppUrl('/learn/plans?similar=two-sum#plan/p1'));

    act(() => window.history.back());
    await waitFor(() => expect(location.search).toBe(''));
    expect(nav.result.current.route).toBe(plansRoute);

    act(() => window.history.back());
    await waitFor(() => expect(location.pathname).toBe('/learn/memory/rooms'));
    await waitFor(() => expect(nav.result.current.route).toBe(problemsRoute));
  });

  it('carries an open Quick Scratch drawer through an in-app link', () => {
    window.history.replaceState(null, '', '/learn/memory/rooms?scratch=pad-1&anim=two-sum');
    const nav = renderHook(() => useWorkspaceNavigation(), { wrapper });
    act(() => nav.result.current.navigateToAppUrl('/learn/plans'));
    expect(`${location.pathname}${location.search}`).toBe('/learn/plans?scratch=pad-1');
  });
});
