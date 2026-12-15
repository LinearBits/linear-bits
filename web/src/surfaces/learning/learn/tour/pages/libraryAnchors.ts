/**
 * `data-tour` anchors for the Library page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `library.<part>`.
 */
export const LIBRARY_TOUR_ANCHORS = {
  /** StudioGalleryChrome — the search box with its topic/problem typeahead. */
  librarySearch: 'library.search',
  /** StudioLibraryFilterRail — the Filters rail (status, difficulty, course, company). */
  libraryFilters: 'library.filters',
  /** LibraryProgressStrip — solved count and the difficulty meters for this view. */
  libraryProgress: 'library.progress',
  /** StudioLibraryTable — the sortable column headers of the problem table. */
  libraryColumns: 'library.columns',
  /** LibraryToolbar — sort menu, Pick one, row density, keyboard map. */
  libraryTools: 'library.tools',
} as const;
