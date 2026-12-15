/**
 * The library views a scratch workspace can show beside its pads: everything the
 * learner kept elsewhere (bookmarks, tags, problem notes, memory rooms, comments)
 * opens in the same tabs and panes as a code, note, or whiteboard scratch.
 *
 * A view is addressed by a reserved id (`view-bookmarks`, …) that the
 * multi-scratch store accepts in its active id and pane columns next to scratch
 * ids. The ids are an on-disk and URL (`?scratch=`) contract — never rename one.
 */
export type ScratchViewKey = 'bookmarks' | 'tags' | 'notes' | 'rooms' | 'comments';

export const SCRATCH_VIEW_KEYS: readonly ScratchViewKey[] = [
  'bookmarks',
  'tags',
  'notes',
  'rooms',
  'comments',
];

const VIEW_PREFIX = 'view-';
const KEYS: ReadonlySet<string> = new Set(SCRATCH_VIEW_KEYS);

export function scratchViewId(key: ScratchViewKey): string {
  return `${VIEW_PREFIX}${key}`;
}

/** The view a tab id names, or null for a scratch id. */
export function scratchViewKey(id: string): ScratchViewKey | null {
  if (!id.startsWith(VIEW_PREFIX)) return null;
  const key = id.slice(VIEW_PREFIX.length);
  return KEYS.has(key) ? (key as ScratchViewKey) : null;
}

export function isScratchViewId(id: string): boolean {
  return scratchViewKey(id) !== null;
}

let requestedView: ScratchViewKey | null = null;

/**
 * Asks the next Scratch page to open on a library view — the tag editor's
 * "collected in My Scratch" lands on Tags. In memory only: a link elsewhere in
 * the app, not something a refresh should repeat. Lives here, free of the
 * scratch store, so the problem surfaces that link to Scratch do not pull the
 * store along.
 */
export function requestScratchView(view: ScratchViewKey): void {
  requestedView = view;
}

export function takeScratchViewRequest(): ScratchViewKey | null {
  const view = requestedView;
  requestedView = null;
  return view;
}
