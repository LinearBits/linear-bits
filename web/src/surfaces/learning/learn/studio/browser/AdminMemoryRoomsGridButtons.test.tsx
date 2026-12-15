/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LibraryToolbar } from './LibraryToolbar';
import { StudioLibraryFilterRail } from './StudioLibraryFilterRail';
import { EMPTY_GALLERY_FACETS } from '@/store/study/studioGalleryFacets';

const authMock = vi.hoisted(() => ({
  profile: null as { email?: string; is_admin?: boolean } | null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: authMock.profile, loading: false }),
}));

vi.mock('@/lib/adminAccess', () => ({
  canOpenAdminConsole: (profile: { is_admin?: boolean } | null) => Boolean(profile?.is_admin),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    enterCourseMap: vi.fn(),
  }),
}));

describe('Admin Memory Rooms Grid buttons on Library Page', () => {
  it('hides the Memory Rooms grid button in LibraryToolbar for non-admin users', () => {
    authMock.profile = null;

    render(
      <LibraryToolbar
        canPick={true}
        onPick={vi.fn()}
        pickNoun="problem"
        density="comfortable"
        onDensityChange={vi.fn()}
        compact={false}
        activeCategoryId="arrays"
      />,
    );

    expect(screen.queryByTestId('admin-memory-rooms-grid-btn')).toBeNull();
  });

  it('shows the Memory Rooms grid button in LibraryToolbar for admin users with category link', () => {
    authMock.profile = { email: 'admin@linearbits.com', is_admin: true };

    render(
      <LibraryToolbar
        canPick={true}
        onPick={vi.fn()}
        pickNoun="problem"
        density="comfortable"
        onDensityChange={vi.fn()}
        compact={false}
        activeCategoryId="arrays"
      />,
    );

    const btn = screen.getByTestId('admin-memory-rooms-grid-btn');
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('href')).toBe('/admin/memory-rooms/grid/arrays');
    expect(btn.textContent).toContain('Memory Rooms');
  });

  it('keeps the admin Memory Rooms link out of the filter rail', () => {
    authMock.profile = { email: 'admin@linearbits.com', is_admin: true };

    render(
      <StudioLibraryFilterRail
        hasQuery={false}
        trackId="data-structures"
        categoryId="arrays"
        onPickCourse={vi.fn()}
        onPickTopic={vi.fn()}
        facets={EMPTY_GALLERY_FACETS}
        onFacetsChange={vi.fn()}
        effectiveKind="all"
        onClearFilters={vi.fn()}
      />,
    );

    // The toolbar carries the one admin entry point; the rail holds filters only.
    expect(screen.queryByRole('link', { name: /Memory rooms/i })).toBeNull();
  });
});
