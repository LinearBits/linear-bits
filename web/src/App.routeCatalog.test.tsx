// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const workspace = vi.hoisted(() => ({ route: 'learn' }));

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

describe('RouteCatalogBoundary', () => {
  it('unmounts catalog synchronization after navigation to a public route', async () => {
    const child = <span>Current route</span>;
    const view = render(<RouteCatalogBoundary>{child}</RouteCatalogBoundary>);

    expect(await screen.findByTestId('catalog-provider')).toBeTruthy();

    workspace.route = 'book';
    view.rerender(<RouteCatalogBoundary>{child}</RouteCatalogBoundary>);

    expect(screen.queryByTestId('catalog-provider')).toBeNull();
    expect(screen.getByText('Current route')).toBeTruthy();
  });
});
