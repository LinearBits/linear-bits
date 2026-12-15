/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

const mockAdminModules = vi.hoisted(() =>
  [
    ['content', 'content'],
    ['pages', 'pages'],
    ['interview', 'interview'],
    ['feedback', 'feedback'],
    ['users', 'users'],
    ['billing', 'billing'],
    ['billing-catalog', 'billing-catalog'],
    ['database', 'data'],
    ['config', 'config'],
    ['flags', 'flags'],
    ['templates', 'templates'],
    ['comps', 'comps'],
    ['access', 'access'],
    ['ml', 'ml'],
    ['docs', 'docs'],
  ].map(([id, path]) => ({
    id,
    path,
    component: () => `${id} registered component`,
  })),
);

vi.mock('./shell/AdminGate', () => ({
  AdminGate: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('./shell/AdminRouteGuard', () => ({
  AdminRouteGuard: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('./shell/AdminShell', async () => {
  const { Outlet } = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { AdminShell: () => <Outlet /> };
});

vi.mock('./shell/ToastProvider', () => ({
  ToastProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('./shell/adminRegistry', () => ({ adminModules: mockAdminModules }));
vi.mock('./modules/dashboard/DashboardWorkbench', () => ({
  DashboardWorkbench: () => 'overview workbench',
}));
vi.mock('./modules/launcher/ModuleLauncher', () => ({
  ModuleLauncher: () => 'module launcher',
}));
vi.mock('./modules/content/memory/CategoryMemoryRoomsGridPage', () => ({
  CategoryMemoryRoomsGridPage: () => 'category memory rooms grid',
}));

import { AdminConsoleBody } from './modules/AdminConsoleShell';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminConsoleBody />
    </MemoryRouter>,
  );
}

afterEach(() => cleanup());

describe('admin console routes', () => {
  it('renders the module launcher at /admin', () => {
    renderAt('/admin');
    expect(screen.getByText('module launcher')).toBeTruthy();
  });

  it('renders the operations overview at /admin/overview', async () => {
    renderAt('/admin/overview');
    expect(await screen.findByText('overview workbench')).toBeTruthy();
  });

  it.each(mockAdminModules)(
    'renders the registered $id component at /admin/$path',
    ({ id, path }) => {
      renderAt(`/admin/${path}`);
      expect(screen.getByText(`${id} registered component`)).toBeTruthy();
    },
  );

  it('renders the category memory rooms grid at /admin/memory-rooms/grid and /admin/memory-rooms/grid/:categoryId', async () => {
    const { unmount } = renderAt('/admin/memory-rooms/grid');
    expect(await screen.findByText('category memory rooms grid')).toBeTruthy();
    unmount();

    renderAt('/admin/memory-rooms/grid/arrays');
    expect(await screen.findByText('category memory rooms grid')).toBeTruthy();
  });

  it('redirects an unknown console path to the launcher', () => {
    renderAt('/admin/news');
    expect(screen.getByText('module launcher')).toBeTruthy();
  });
});
