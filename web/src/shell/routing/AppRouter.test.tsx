/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import {
  navigateToAppUrl,
  readCurrentPage,
  registerShellPageSync,
  replaceAppUrl,
} from '@/lib/navigation/appRoute';
import { closeOverlay, openOverlay, updateOverlay } from '@/lib/navigation/overlayRoute';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { AppRouter } from './AppRouter';

function Workspace() {
  const path = useAppPathname();
  return path === '/' ? <Link to="/erp/assistant">Assistant</Link> : <h1>{path}</h1>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

it('updates the visible workspace and shell page when a home shortcut opens ERP', async () => {
  const sync = vi.fn(() => readCurrentPage());
  const unregister = registerShellPageSync(sync);
  try {
    render(
      <AppRouter>
        <Workspace />
      </AppRouter>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Assistant' }));
    expect(window.location.pathname).toBe('/erp/assistant');
    expect(await screen.findByRole('heading', { name: '/erp/assistant' })).toBeTruthy();
    expect(sync).toHaveReturnedWith('erp');
    expect(sync).toHaveBeenCalledTimes(1);

    await act(() => navigateToAppUrl('/erp/hr'));
    expect(screen.getByRole('heading', { name: '/erp/hr' })).toBeTruthy();
    expect(sync).toHaveBeenCalledTimes(1);
  } finally {
    unregister();
  }
});

it('follows a canvas link on the root path without treating overlay changes as screen changes', async () => {
  const sync = vi.fn();
  const unregister = registerShellPageSync(sync);
  try {
    render(
      <AppRouter>
        <Link to="/?focus=canvas">Canvas</Link>
        <Link to="/?focus=canvas&settings=profile">Settings</Link>
      </AppRouter>,
    );
    await act(() => {
      fireEvent.click(screen.getByText('Canvas'));
    });
    expect(sync).toHaveBeenCalledTimes(1);
    await act(() => {
      fireEvent.click(screen.getByText('Settings'));
    });
    expect(sync).toHaveBeenCalledTimes(1);
  } finally {
    unregister();
  }
});

it.each([
  ['/learn/studio?item=one', '/learn/studio?item=two', '/learn/studio?item=two&scratch=new'],
  [
    '/learn/mobile',
    '/learn/mobile#topic/prep-arrays-all',
    '/learn/mobile?scratch=new#topic/prep-arrays-all',
  ],
  ['/missing-page', '/', '/?settings=profile'],
])('syncs the screen from %s to %s and ignores overlay-only changes', (from, to, overlay) => {
  window.history.replaceState(null, '', from);
  const sync = vi.fn();
  const unregister = registerShellPageSync(sync);
  try {
    navigateToAppUrl(to);
    expect(sync).toHaveBeenCalledTimes(1);
    navigateToAppUrl(overlay);
    expect(sync).toHaveBeenCalledTimes(1);
  } finally {
    unregister();
  }
});

it('pops the duplicate entry after closing an overlay opened inside a routed app', async () => {
  window.history.replaceState(null, '', '/erp');
  render(
    <AppRouter>
      <Workspace />
    </AppRouter>,
  );
  const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  await act(() => replaceAppUrl('/erp/assistant', { scroll: 42 }));
  await act(() => openOverlay('settings', 'profile'));
  await act(() => updateOverlay({ settings: 'appearance' }));
  await act(() => {
    expect(closeOverlay('settings')).toBe(true);
  });
  await vi.waitFor(() => expect(back).toHaveBeenCalledTimes(1));
  expect(window.location.search).toBe('');
  expect(window.history.state.usr).toEqual({ scroll: 42 });
});
