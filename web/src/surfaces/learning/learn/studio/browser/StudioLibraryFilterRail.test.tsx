/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudioLibraryFilterRail } from './StudioLibraryFilterRail';
import { EMPTY_GALLERY_FACETS, type GalleryFacets } from '@/store/study/studioGalleryFacets';
import type { LibraryFacetCounts } from '@/store/study/studioLibraryRows';

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterCourseMap: vi.fn() }),
}));

const COMPANIES = ['google', 'meta', 'amazon', 'microsoft', 'apple', 'uber'];

function counts(companies: readonly string[]): LibraryFacetCounts {
  return {
    total: 6,
    saved: 0,
    status: { todo: 6, attempted: 0, solved: 0 },
    difficulty: { Easy: 2, Medium: 2, Hard: 2 },
    kind: { problem: 6, reading: 0, quiz: 0 },
    kindInScope: { problem: 6, reading: 0, quiz: 0 },
    game: { unplayed: 0, playing: 0, cleared: 0 },
    companies: companies.map((id, index) => ({ id, name: id, count: 10 - index })),
    patterns: [],
    access: { free: 6, pro: 0 },
  };
}

function renderRail(facets: GalleryFacets, companies: readonly string[]) {
  return render(
    <StudioLibraryFilterRail
      hasQuery={false}
      trackId={null}
      categoryId={null}
      onPickCourse={vi.fn()}
      onPickTopic={vi.fn()}
      facets={facets}
      onFacetsChange={vi.fn()}
      effectiveKind="problem"
      onClearFilters={vi.fn()}
      counts={counts(companies)}
    />,
  );
}

describe('StudioLibraryFilterRail company list', () => {
  it('keeps every company reachable when the picked one is outside this scope', () => {
    renderRail({ ...EMPTY_GALLERY_FACETS, company: 'netflix' }, COMPANIES);
    const group = screen.getByRole('group', { name: 'Company' });
    const names = within(group)
      .getAllByRole('button')
      .map((button) => button.textContent?.replace(/\d+$/, ''));
    expect(names).toEqual([...COMPANIES, 'Netflix']);
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  it('previews six companies and lists the rest on demand', () => {
    renderRail(EMPTY_GALLERY_FACETS, [...COMPANIES, 'adobe', 'oracle']);
    const group = screen.getByRole('group', { name: 'Company' });
    expect(within(group).getAllByRole('button')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 8' }));
    expect(within(group).getAllByRole('button')).toHaveLength(8);
  });

  it('empties a filled find box on Escape', () => {
    renderRail(EMPTY_GALLERY_FACETS, [...COMPANIES, 'adobe', 'oracle', 'netflix']);
    const find = screen.getByRole('searchbox', { name: 'Find company' }) as HTMLInputElement;
    fireEvent.change(find, { target: { value: 'goo' } });
    expect(
      within(screen.getByRole('group', { name: 'Company' })).getAllByRole('button'),
    ).toHaveLength(1);
    fireEvent.keyDown(find, { key: 'Escape' });
    expect(find.value).toBe('');
    expect(
      within(screen.getByRole('group', { name: 'Company' })).getAllByRole('button'),
    ).toHaveLength(6);
  });

  it('draws each company with its logo', () => {
    renderRail(EMPTY_GALLERY_FACETS, COMPANIES);
    const google = within(screen.getByRole('group', { name: 'Company' })).getByRole('button', {
      name: /^google/,
    });
    expect(google.querySelector('.company-avatar img')).toBeTruthy();
  });
});
