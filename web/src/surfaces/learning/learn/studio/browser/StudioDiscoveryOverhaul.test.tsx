// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';
import { resetStudyListsForTests } from '@/store/persistence/studyLists';
import {
  writeGalleryBlindMode,
  writeGalleryViewMode,
  writeLibraryViewState,
  DEFAULT_LIBRARY_SORT,
} from '@/store/study/studioGalleryPrefs';
import { EMPTY_GALLERY_FACETS } from '@/store/study/studioGalleryFacets';
import { StudioGallery } from './StudioBrowser';

vi.mock(
  '@/content/companyInterviewData',
  () => import('@/content/companyInterviewData.testSupport'),
);
vi.mock('@/shell/config/loadProblemVerifications', () => ({
  ensureProblemVerificationsLoaded: () => undefined,
}));
vi.mock('@/hooks/useDojoProgressSync', () => ({
  useDojoProgressSync: () => undefined,
}));

const nav = vi.hoisted(() => ({
  activeTrackId: null as string | null,
  activeCategoryId: null as string | null,
  enterBrowse: vi.fn(),
  openProblem: vi.fn(),
  enterCourseMap: vi.fn(),
  problemSourceNotice: null,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));

describe('StudioGallery discovery overhaul', () => {
  beforeEach(() => {
    setLiveCatalog(
      buildCatalog([
        {
          id: 'arrays',
          title: 'Arrays & Two Pointers',
          topics: [
            {
              id: 'searching',
              title: 'Searching',
              items: [
                {
                  id: 'two-sum',
                  kind: 'problem',
                  pluginId: 'two-sum',
                  title: 'Two Sum',
                  difficulty: 'Easy',
                  accessTier: 'free',
                },
                {
                  id: 'two-sum-sorted',
                  kind: 'problem',
                  pluginId: 'two-sum-sorted',
                  title: 'Two Sum II (Sorted)',
                  difficulty: 'Medium',
                  accessTier: 'free',
                },
                {
                  id: 'extra-array-problem',
                  kind: 'problem',
                  pluginId: 'extra-array-problem',
                  title: 'Extra Array Drill',
                  difficulty: 'Hard',
                  accessTier: 'pro',
                },
              ],
            },
          ],
        },
        {
          id: 'trees',
          title: 'Trees & BSTs',
          topics: [
            {
              id: 'trees-core',
              title: 'Trees Core',
              items: [
                {
                  id: 'invert-binary-tree',
                  kind: 'problem',
                  pluginId: 'invert-binary-tree',
                  title: 'Invert Binary Tree',
                  difficulty: 'Easy',
                  accessTier: 'free',
                },
              ],
            },
          ],
        },
      ]),
    );
    resetStudyListsForTests();
    writeGalleryViewMode('flat');
    writeGalleryBlindMode(false);
    writeLibraryViewState({
      scope: 'all',
      facets: EMPTY_GALLERY_FACETS,
      sort: DEFAULT_LIBRARY_SORT,
      page: 0,
      query: '',
      lastOpenedId: null,
    });
    window.history.replaceState({}, '', '/learn/studio');
    vi.clearAllMocks();
  });

  afterEach(() => {
    resetStudyListsForTests();
    writeGalleryViewMode('flat');
    writeGalleryBlindMode(false);
  });

  it('renders the Daily Challenge strip and opens the Monthly Calendar popover', () => {
    render(<StudioGallery />);

    const strip = screen.getByTestId('daily-challenge-strip');
    expect(strip).toBeTruthy();

    const calBtn = screen.getByTestId('daily-calendar-trigger');
    fireEvent.click(calBtn);

    const dialog = screen.getByTestId('daily-calendar-popover');
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /previous month/i })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('daily-calendar-popover')).toBeNull();
  });

  it('filters by flagship Core 75 sheet pill and switches to Grouped-by-Topic view', () => {
    render(<StudioGallery />);

    const core75Pill = screen.getByTestId('library-sheet-pill-linearbits-75');
    fireEvent.click(core75Pill);
    expect(core75Pill.getAttribute('aria-pressed')).toBe('true');

    const byTopicBtn = screen.getByTestId('library-view-mode-toggle');
    fireEvent.click(byTopicBtn);

    const grouped = screen.getByTestId('studio-library-grouped-view');
    expect(grouped).toBeTruthy();
    expect(within(grouped).getAllByRole('button').length).toBeGreaterThan(1);
  });

  it('toggles Blind Mode to hide difficulty and topic labels in the table', () => {
    render(<StudioGallery />);

    const blindBtn = screen.getByTestId('library-blind-mode-toggle');
    expect(blindBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(blindBtn);
    expect(blindBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByText('Hidden').length).toBeGreaterThan(0);
    expect(document.querySelector('[class*="studio-library-table__open--"]')).toBeNull();
  });

  it('creates a custom study list from a table row and filters by it in the sheet bar', async () => {
    render(<StudioGallery />);

    const pickerBtn = screen.getByTestId('add-to-list-two-sum');
    fireEvent.click(pickerBtn);

    const popover = screen.getByRole('dialog', { name: /save to study list/i });
    const nameInput = within(popover).getByPlaceholderText(/new list name/i);
    fireEvent.change(nameInput, { target: { value: 'Meta Onsite Prep' } });
    fireEvent.click(within(popover).getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(
        within(screen.getByTestId('library-sheet-bar')).getByText('Meta Onsite Prep'),
      ).toBeTruthy();
    });

    const listPill = within(screen.getByTestId('library-sheet-bar')).getByRole('button', {
      name: /meta onsite prep/i,
    });
    fireEvent.click(listPill);
    expect(listPill.getAttribute('aria-pressed')).toBe('true');
    // Filtered to the single problem added when creating the list.
    expect(screen.getAllByRole('row').length).toBe(2); // 1 header + 1 data row
  });
});
