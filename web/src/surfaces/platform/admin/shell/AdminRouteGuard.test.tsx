/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AdminRouteGuard } from '@admin/shell/AdminRouteGuard';
import type { Profile } from '@linearbits/shared/api/types';

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));

let mockProfile: Profile | null = null;

afterEach(() => cleanup());

/** Every registered module path, plus the registry-less operations overview. */
const guardedPaths = [
  '/admin/content',
  '/admin/pages',
  '/admin/interview',
  '/admin/feedback',
  '/admin/users',
  '/admin/billing',
  '/admin/billing-catalog',
  '/admin/data',
  '/admin/config',
  '/admin/overview',
];

/**
 * Modules no legacy role can list. Revenue and the Billing Catalog are
 * owner-only financial modules (migration 335).
 */
const adminOnlyPaths = [
  '/admin/interview',
  '/admin/billing',
  '/admin/billing-catalog',
  '/admin/data',
  '/admin/config',
];

function profileFor(role: 'owner' | 'admin' | 'support' | 'editor'): Profile {
  return {
    id: `${role}-1`,
    // Only the platform account can hold the owner role (migration 335).
    email: role === 'owner' ? 'admin@linearbits.com' : `${role}@example.com`,
    display_name: role,
    avatar_seed: role,
    is_admin: role === 'owner',
    admin_role: role,
    is_anonymous: false,
    xp: 0,
    level: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

/** The launcher's stand-in: it surfaces the reason the guard sent us here. */
function Dashboard() {
  const notice = (useLocation().state as { adminNotice?: string } | null)?.adminNotice;
  return (
    <div data-testid="dashboard">
      dashboard<span data-testid="notice">{notice ?? ''}</span>
    </div>
  );
}

/** Console pages routed outside the registry, guarded like the module that owns them. */
const nestedPaths = ['/admin/memory-rooms/grid', '/admin/memory-rooms/grid/:categoryId'];

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin" element={<Dashboard />} />
        {[...guardedPaths, ...nestedPaths].map((guardedPath) => (
          <Route
            key={guardedPath}
            path={guardedPath}
            element={
              <AdminRouteGuard>
                <div data-testid="allowed">allowed</div>
              </AdminRouteGuard>
            }
          />
        ))}
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminRouteGuard', () => {
  // UI-only: the Go admin API remains the source of truth for each module.
  it('allows support on users and feedback', () => {
    mockProfile = {
      id: 'u2',
      email: 'support@example.com',
      display_name: 'Support',
      avatar_seed: 'support',
      is_admin: false,
      admin_role: 'support',
      is_anonymous: false,
      xp: 0,
      level: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };

    for (const path of ['/admin/users', '/admin/feedback']) {
      const view = renderAt(path);
      expect(screen.getByTestId('allowed')).toBeTruthy();
      view.unmount();
    }
  });

  it('blocks support from product and system modules', () => {
    mockProfile = {
      id: 'u2',
      email: 'support@example.com',
      display_name: 'Support',
      avatar_seed: 'support',
      is_admin: false,
      admin_role: 'support',
      is_anonymous: false,
      xp: 0,
      level: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const content = renderAt('/admin/content');
    expect(screen.queryByTestId('allowed')).toBeNull();
    expect(screen.getByTestId('dashboard')).toBeTruthy();
    content.unmount();

    renderAt('/admin/config');
    expect(screen.queryByTestId('allowed')).toBeNull();
    expect(screen.getByTestId('dashboard')).toBeTruthy();
  });

  it('allows editors on content and pages but blocks the database', () => {
    mockProfile = {
      id: 'u3',
      email: 'editor@example.com',
      display_name: 'Editor',
      avatar_seed: 'editor',
      is_admin: false,
      admin_role: 'editor',
      is_anonymous: false,
      xp: 0,
      level: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const content = renderAt('/admin/content');
    expect(screen.getByTestId('allowed')).toBeTruthy();
    content.unmount();

    const pages = renderAt('/admin/pages');
    expect(screen.getByTestId('allowed')).toBeTruthy();
    pages.unmount();

    renderAt('/admin/data');
    expect(screen.queryByTestId('allowed')).toBeNull();
    expect(screen.getByTestId('dashboard')).toBeTruthy();
  });

  it('opens the memory-room grid with the Content grant, not with any admin role', () => {
    for (const path of ['/admin/memory-rooms/grid', '/admin/memory-rooms/grid/arrays']) {
      mockProfile = profileFor('support');
      const blocked = renderAt(path);
      expect(screen.queryByTestId('allowed')).toBeNull();
      expect(screen.getByTestId('notice').textContent).toBe(
        'Content Studio is not part of your console access.',
      );
      blocked.unmount();

      mockProfile = profileFor('editor');
      const allowed = renderAt(path);
      expect(screen.getByTestId('allowed')).toBeTruthy();
      allowed.unmount();

      // A grant on another module does not open it either.
      mockProfile = { ...profileFor('admin'), admin_modules: { users: 'manage' } };
      const otherGrant = renderAt(path);
      expect(screen.queryByTestId('allowed')).toBeNull();
      otherGrant.unmount();
    }
  });

  it('allows full admins on every module route', () => {
    mockProfile = profileFor('owner');

    for (const path of guardedPaths) {
      const view = renderAt(path);
      expect(screen.getByTestId('allowed')).toBeTruthy();
      view.unmount();
    }
  });

  it.each(['support', 'editor'] as const)('blocks %s operators from admin-only modules', (role) => {
    mockProfile = profileFor(role);

    for (const path of adminOnlyPaths) {
      const view = renderAt(path);
      expect(screen.queryByTestId('allowed')).toBeNull();
      expect(screen.getByTestId('dashboard')).toBeTruthy();
      view.unmount();
    }
  });

  it('keeps Revenue and the Billing Catalog with the platform owner alone', () => {
    // A saved billing grant cannot open an owner-only module.
    mockProfile = {
      ...profileFor('admin'),
      admin_modules: { billing: 'manage', 'billing-catalog': 'manage' },
    };
    for (const path of ['/admin/billing', '/admin/billing-catalog']) {
      const view = renderAt(path);
      expect(screen.queryByTestId('allowed')).toBeNull();
      view.unmount();
    }

    // An owner role on any account but the platform one is a grant-limited admin.
    mockProfile = { ...profileFor('owner'), email: 'owner@example.com' };
    for (const path of ['/admin/billing', '/admin/overview']) {
      const view = renderAt(path);
      expect(screen.queryByTestId('allowed')).toBeNull();
      view.unmount();
    }
  });

  // The launcher already hides what a role cannot list, so the only way here is
  // a bookmark or a mid-session downgrade — exactly when silence reads as a
  // broken link rather than a refusal.
  it('carries the reason for the refusal across the redirect', () => {
    mockProfile = profileFor('support');

    const config = renderAt('/admin/config');
    expect(screen.getByTestId('notice').textContent).toBe(
      'Site Config is not part of your console access.',
    );
    config.unmount();

    renderAt('/admin/overview');
    expect(screen.getByTestId('notice').textContent).toBe(
      'Operations overview is only available to the platform owner.',
    );
  });

  it('allows only full admins on the operations overview', () => {
    mockProfile = profileFor('owner');
    const admin = renderAt('/admin/overview');
    expect(screen.getByTestId('allowed')).toBeTruthy();
    admin.unmount();

    for (const role of ['support', 'editor'] as const) {
      mockProfile = profileFor(role);
      const view = renderAt('/admin/overview');
      expect(screen.queryByTestId('allowed')).toBeNull();
      expect(screen.getByTestId('dashboard')).toBeTruthy();
      view.unmount();
    }
  });
});
