// @vitest-environment happy-dom

import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const workspace = vi.hoisted(() => ({ route: 'home' }));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ settingsOpen: false }),
  useWorkspaceNavigation: () => ({ route: workspace.route }),
}));

vi.mock('./surfaces/learning/content/CatalogProvider', () => ({
  CatalogProvider: ({ children }: { children: ReactNode }) => (
    <div data-testid="catalog-provider">{children}</div>
  ),
}));

import { RouteCatalogBoundary } from './App';
import { RouteFocusManager, resetRouteFocusTracking } from './shell/routing/RouteFocusManager';

function Harness() {
  return (
    <>
      <main id="main-content" tabIndex={-1}>
        Main region
      </main>
      <button tabIndex={0} type="button">
        Nav link
      </button>
      <RouteFocusManager />
    </>
  );
}

function BoundaryHarness() {
  return (
    <RouteCatalogBoundary>
      <Harness />
    </RouteCatalogBoundary>
  );
}

describe('RouteFocusManager', () => {
  beforeEach(() => {
    resetRouteFocusTracking();
  });

  afterEach(() => {
    workspace.route = 'home';
  });

  it('does not steal focus on initial mount', () => {
    workspace.route = 'home';
    render(<Harness />);

    expect(document.activeElement).not.toBe(document.getElementById('main-content'));
  });

  it('moves focus to #main-content when the route changes', () => {
    workspace.route = 'home';
    const view = render(<Harness />);
    view.getByRole('button', { name: 'Nav link' }).focus();

    workspace.route = 'learn';
    view.rerender(<Harness />);

    expect(document.activeElement).toBe(document.getElementById('main-content'));
  });

  it('leaves focus alone when rerendering on the same route', () => {
    workspace.route = 'learn';
    const view = render(<Harness />);
    const button = view.getByRole('button', { name: 'Nav link' });
    button.focus();

    view.rerender(<Harness />);

    expect(document.activeElement).toBe(button);
  });

  it('moves focus when navigation remounts the tree across the catalog boundary', async () => {
    workspace.route = 'home';
    const view = render(<BoundaryHarness />);
    view.getByRole('button', { name: 'Nav link' }).focus();

    workspace.route = 'learn';
    view.rerender(<BoundaryHarness />);

    // home -> learn swaps the boundary's tree shape: the catalog chunk suspends,
    // then AppFrame's subtree (including RouteFocusManager) remounts inside it.
    expect(await screen.findByTestId('catalog-provider')).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(document.getElementById('main-content'));
    });
  });

  it('does not steal focus when the tree remounts on the same route', () => {
    workspace.route = 'learn';
    render(<Harness />).unmount();

    render(<Harness />);

    expect(document.activeElement).not.toBe(document.getElementById('main-content'));
  });
});
