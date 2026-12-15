/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { StudioItemCrumb } from './StudioItemCrumb';

const mocks = vi.hoisted(() => ({
  segments: [] as Array<{
    kind: 'track' | 'category' | 'topic';
    label: string;
    trackId?: string;
    categoryId?: string;
  }>,
  enterBrowse: vi.fn(),
}));

vi.mock('@/content/browse', () => ({
  catalogSegmentsForItem: () => mocks.segments,
  catalogTrailForItem: () => mocks.segments.map((segment) => segment.label),
  browseBreadcrumbForItem: () => ({}),
}));

vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({}),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterBrowse: mocks.enterBrowse }),
}));

describe('StudioItemCrumb', () => {
  afterEach(() => {
    mocks.enterBrowse.mockReset();
  });

  it('renders nothing when the trail is empty', () => {
    mocks.segments = [];
    const { container } = render(<StudioItemCrumb itemId="missing" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a Library root and a Track › Category › Topic trail', () => {
    mocks.segments = [
      { kind: 'track', label: 'Algorithms', trackId: 'algorithms' },
      {
        kind: 'category',
        label: 'Dynamic Programming',
        trackId: 'algorithms',
        categoryId: 'dynamic-programming',
      },
      { kind: 'topic', label: '1-D tables', trackId: 'algorithms' },
    ];
    render(<StudioItemCrumb itemId="dp-overlapping-subproblems" />);

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(nav.getAttribute('title')).toBe(
      'Library › Algorithms › Dynamic Programming › 1-D tables',
    );
    expect(nav.querySelector('.studio-item-crumb__current')?.textContent).toBe('1-D tables');
    expect(nav.querySelectorAll('.studio-item-crumb__sep').length).toBe(3);

    fireEvent.click(screen.getByRole('button', { name: 'Library' }));
    expect(mocks.enterBrowse).toHaveBeenLastCalledWith();

    fireEvent.click(screen.getByRole('button', { name: 'Algorithms' }));
    expect(mocks.enterBrowse).toHaveBeenLastCalledWith('algorithms');

    fireEvent.click(screen.getByRole('button', { name: 'Dynamic Programming' }));
    expect(mocks.enterBrowse).toHaveBeenLastCalledWith('algorithms', 'dynamic-programming');
  });
});
