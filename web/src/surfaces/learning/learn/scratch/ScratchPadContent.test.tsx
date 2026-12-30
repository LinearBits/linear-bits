// @vitest-environment happy-dom

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { setBookmarks } from '@/store/persistence/bookmarks';
import {
  addItemTag,
  removeItemTag,
  resetProblemTagsForTests,
} from '@/store/persistence/problemTags';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  getItemNote,
  notesSnapshot,
  setItemNote,
} from '@/store/persistence/notes';
import { resetMultiScratchesForTests } from '@/store/persistence/multiScratchStore';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { ScratchPadContent } from './ScratchPadContent';
import { requestScratchView } from '@/store/persistence/scratchViews';

const savedId = 'two-sum-sorted';
const taggedId = 'binary-search';

const mockAuth = {
  present: true,
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: false,
  plan: 'pro',
};

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    mockAuth.present
      ? {
          configured: mockAuth.configured,
          loading: mockAuth.loading,
          authUnavailable: mockAuth.authUnavailable,
          isAnonymous: mockAuth.isAnonymous,
          profile: mockAuth.isAnonymous
            ? null
            : { id: 'learner-1', plan_id: mockAuth.plan, subscription_status: 'active' },
        }
      : null,
}));

const mockEntitlements = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared/billing/EntitlementsProvider')>()),
  useOptionalEntitlements: () => mockEntitlements.value,
}));

const openProblem = vi.fn();
const enterBrowse = vi.fn();
const enterMemoryRooms = vi.fn();
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem, enterBrowse, enterMemoryRooms }),
  useWorkspaceAppearance: () => ({ theme: 'dark', themePreset: 'default' }),
  // The marks tag editor renders inside workbench rows; route 'scratch' keeps
  // its "collected in My Scratch" self-link hidden here, as on the real page.
  useOptionalWorkspaceNavigation: () => ({ openProblem, enterBrowse, route: 'scratch' }),
}));

const promptLockedAccess = vi.fn();
// Reads the account's comments from the server; covered in its own test.
vi.mock('./ScratchCommentsPanel', () => ({ ScratchCommentsPanel: () => null }));

vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess }),
}));

function clearAllNotes(): void {
  for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
}

/** Shows a library view in the focused pane, from the navigator. */
function openView(label: RegExp): void {
  fireEvent.click(within(navigator()).getByRole('button', { name: label }));
}

function navigator(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Scratch navigator' });
}

/** Row buttons read "<title> <topic>" — match the (regex-escaped) title prefix. */
function rowName(id: string): RegExp {
  const title = staticCatalog.getItem(id)!.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${title}`);
}

// The block editor, reduced to a textarea over the document's plain text.
vi.mock('@/components/shared/TiptapBlockEditor', async () => {
  const blocks = await import('@/store/persistence/scratchNoteBlocks');
  return {
    TiptapBlockNotesEditor: ({
      value,
      onChange,
    }: {
      value: string;
      onChange: (json: string) => void;
    }) => (
      <textarea
        aria-label="Scratch note"
        value={blocks.plainTextFromNoteBlocks(value)}
        onChange={(event) => onChange(blocks.blocksJsonFromMarkdown(event.target.value))}
      />
    ),
  };
});

describe('ScratchPadContent', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/scratch');
    localStorage.clear();
    resetMultiScratchesForTests();
    setLiveCatalog(staticCatalog, 'static');
    setBookmarks([]);
    resetProblemTagsForTests();
    clearAllNotes();
    openProblem.mockClear();
    enterBrowse.mockClear();
    promptLockedAccess.mockClear();
    mockAuth.present = true;
    mockAuth.configured = true;
    mockAuth.loading = false;
    mockAuth.authUnavailable = false;
    mockAuth.isAnonymous = false;
    mockAuth.plan = 'pro';
    mockEntitlements.value = null;
  });

  it('opens the signed-in Starter scratch editor without a paywall', async () => {
    mockAuth.plan = 'starter';
    render(<ScratchPadContent />);
    expect(screen.getByRole('heading', { level: 1, name: 'My Scratch' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Your scratch pad is a Pro benefit' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Get Pro to save notes/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Sign in free to save notes/ })).toBeNull();
    expect(await screen.findByRole('textbox', { name: 'Scratch note' })).toBeTruthy();
  });

  it.each([
    ['loading', { loading: true, me: null, meError: false }],
    ['failed', { loading: false, me: null, meError: true }],
  ])(
    'shows the account’s own browser note but no upsell while the plan read is %s',
    async (_label, state) => {
      setBookmarks([savedId]);
      setItemNote(SCRATCH_PAD_ITEM_ID, 'Private note');
      mockEntitlements.value = { ...state, can: () => false };
      render(<ScratchPadContent />);
      expect(
        screen.queryByRole('heading', { name: 'Your scratch pad is a Pro benefit' }),
      ).toBeNull();
      expect(screen.queryByRole('button', { name: /Get Pro/ })).toBeNull();
      expect(screen.queryByText('Saved in this browser, not in your account.')).toBeNull();
      // Saved learning is in this browser for every settled account; only the
      // account sync waits on the plan, so nothing promises it yet.
      expect(
        ((await screen.findByRole('textbox', { name: 'Scratch note' })) as HTMLTextAreaElement)
          .value,
      ).toBe('Private note');
      expect(screen.queryByText(/sync(ed|s) to your account/i)).toBeNull();
    },
  );

  it('holds saved content while the signed-in identity is still settling', () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, 'Private note');
    mockAuth.loading = true;
    render(<ScratchPadContent />);
    expect(screen.queryByRole('heading', { name: 'Your scratch pad is a Pro benefit' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Get Pro/ })).toBeNull();
    expect(screen.queryByText('Saved in this browser, not in your account.')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Scratch note' })).toBeNull();
    expect(screen.queryByText('Private note')).toBeNull();
  });

  it('opens the pad for a settled guest with browser-local scratch writing', () => {
    mockAuth.isAnonymous = true;
    render(<ScratchPadContent />);

    expect(screen.getByRole('heading', { level: 1, name: 'My Scratch' })).toBeTruthy();
    expect(screen.getByText(/Bookmarks and tags stay on this device/i)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Scratch pad features' })).toBeNull();
    expect(screen.getByText('Saved in this browser')).toBeTruthy();
    expect(promptLockedAccess).not.toHaveBeenCalled();
  });

  it('keeps the full surface for provider-less builds', () => {
    mockAuth.present = false;
    render(<ScratchPadContent />);
    expect(screen.getByRole('heading', { level: 1, name: 'My Scratch' })).toBeTruthy();
  });

  it('keeps bookmarks and tags as separate tabs of the one workspace, with live totals', () => {
    setBookmarks([savedId]);
    addItemTag(taggedId, 'tricky');
    setItemNote(taggedId, 'remember the mid overflow');
    render(<ScratchPadContent />);

    const stats = screen.getByLabelText('Scratch pad totals');
    expect(within(stats).getByText('saved').nextElementSibling?.textContent).toBe('1');
    expect(within(stats).getByText('tag').nextElementSibling?.textContent).toBe('1');
    expect(within(stats).getByText('note').nextElementSibling?.textContent).toBe('1');

    // The navigator counts what each view lists.
    expect(within(navigator()).getByRole('button', { name: /^Bookmarks/ }).textContent).toContain(
      '1',
    );
    expect(
      within(navigator()).getByRole('button', { name: /^Problem notes/ }).textContent,
    ).toContain('1');

    openView(/^Bookmarks/);
    const bookmarks = screen.getByRole('region', { name: 'Bookmarks' });
    expect(within(bookmarks).getByRole('button', { name: rowName(savedId) })).toBeTruthy();
    expect(within(bookmarks).queryByRole('button', { name: rowName(taggedId) })).toBeNull();
    // One pane: Tags takes Bookmarks' place.
    openView(/^Tags/);
    expect(screen.queryByRole('region', { name: 'Bookmarks' })).toBeNull();
    const tags = screen.getByRole('region', { name: 'Your tags' });
    fireEvent.click(within(tags).getByRole('button', { name: rowName(taggedId) }));
    expect(openProblem).toHaveBeenCalledWith(taggedId);
  });

  it('filters tags without removing the bookmark, and search narrows both views', () => {
    setBookmarks([savedId]);
    addItemTag(taggedId, 'tricky');
    addItemTag(savedId, 'warmup');
    render(<ScratchPadContent />);

    openView(/^Bookmarks/);
    fireEvent.click(screen.getByRole('button', { name: 'Open Tags to the side' }));
    const bookmarks = screen.getByRole('region', { name: 'Bookmarks' });
    const tags = screen.getByRole('region', { name: 'Your tags' });
    const savedTitle = rowName(savedId);
    const taggedTitle = rowName(taggedId);

    fireEvent.click(within(tags).getByRole('button', { name: /#tricky/ }));
    expect(within(bookmarks).getByRole('button', { name: savedTitle })).toBeTruthy();
    expect(within(tags).queryByRole('button', { name: savedTitle })).toBeNull();
    expect(within(tags).getByRole('button', { name: taggedTitle })).toBeTruthy();

    // Toggling the same tag chip clears the filter.
    fireEvent.click(within(tags).getByRole('button', { name: /#tricky/ }));
    fireEvent.change(within(bookmarks).getByRole('searchbox', { name: 'Search bookmarks' }), {
      target: { value: staticCatalog.getItem(savedId)!.title },
    });
    expect(
      (within(tags).getByRole('searchbox', { name: 'Search tagged problems' }) as HTMLInputElement)
        .value,
    ).toBe(staticCatalog.getItem(savedId)!.title);
    expect(within(bookmarks).getByRole('button', { name: savedTitle })).toBeTruthy();
    expect(within(tags).getByRole('button', { name: savedTitle })).toBeTruthy();
    expect(within(tags).queryByRole('button', { name: taggedTitle })).toBeNull();
  });

  it('holds scratch content while account identity is unresolved', () => {
    mockAuth.loading = true;
    render(<ScratchPadContent />);
    expect(screen.queryByRole('heading', { level: 1, name: 'My Scratch' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Scratch navigator' })).toBeNull();
  });

  it('narrows tag chip counts to what the live search would actually show', () => {
    setBookmarks([savedId]);
    addItemTag(taggedId, 'tricky');
    render(<ScratchPadContent />);

    openView(/^Tags/);
    fireEvent.click(screen.getByRole('button', { name: 'Open Bookmarks to the side' }));
    const tags = screen.getByRole('region', { name: 'Your tags' });
    fireEvent.change(within(tags).getByRole('searchbox', { name: 'Search tagged problems' }), {
      target: { value: staticCatalog.getItem(savedId)!.title },
    });

    // The tagged problem no longer matches, so its chip drops out entirely.
    expect(within(tags).queryByRole('button', { name: /#tricky/ })).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Bookmarks' })).getByRole('button', {
        name: rowName(savedId),
      }),
    ).toBeTruthy();
  });

  it('resets a tag filter whose last row was untagged instead of leaving it stuck', () => {
    addItemTag(taggedId, 'tricky');
    render(<ScratchPadContent />);

    openView(/^Tags/);
    const tags = screen.getByRole('region', { name: 'Your tags' });
    fireEvent.click(within(tags).getByRole('button', { name: /#tricky/ }));
    expect(
      within(tags)
        .getByRole('button', { name: /#tricky/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    act(() => {
      removeItemTag(taggedId, 'tricky');
    });
    expect(within(tags).queryByRole('button', { name: /#tricky/ })).toBeNull();
    expect(within(tags).getByText(/Add your own tags/)).toBeTruthy();
  });

  it('sorts bookmarks by recency first and by title on demand', () => {
    // "Two sum II (sorted)" saved AFTER "Binary search" → newer save ranks
    // first under Recent, while A–Z puts Binary search back on top.
    setBookmarks([taggedId, savedId]);
    render(<ScratchPadContent />);

    openView(/^Bookmarks/);
    const bookmarks = screen.getByRole('region', { name: 'Bookmarks' });
    const savedTitle = staticCatalog.getItem(savedId)!.title;
    const taggedTitle = staticCatalog.getItem(taggedId)!.title;

    const firstTitle = () =>
      within(bookmarks)
        .getAllByRole('listitem')
        .map((li) => within(li).getAllByRole('button')[0]!.textContent)[0];
    expect(firstTitle()).toContain(savedTitle);

    fireEvent.click(within(bookmarks).getByRole('button', { name: 'A–Z' }));
    expect(firstTitle()).toContain(taggedTitle);
  });

  it('restores the search, tag filter, and sort a refreshed URL names', () => {
    setBookmarks([taggedId, savedId]);
    addItemTag(taggedId, 'tricky');
    window.history.replaceState(null, '', '/learn/scratch?q=binary&tag=tricky&sort=title');
    render(<ScratchPadContent />);

    openView(/^Tags/);
    const tags = screen.getByRole('region', { name: 'Your tags' });
    expect(
      (within(tags).getByRole('searchbox', { name: 'Search tagged problems' }) as HTMLInputElement)
        .value,
    ).toBe('binary');
    expect(
      within(tags)
        .getByRole('button', { name: /#tricky/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(tags).getByRole('button', { name: 'A–Z' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('writes the workbench view to the URL in place', () => {
    vi.useFakeTimers();
    try {
      addItemTag(taggedId, 'tricky');
      window.history.replaceState(null, '', '/learn/scratch');
      const push = vi.spyOn(window.history, 'pushState');
      render(<ScratchPadContent />);

      openView(/^Tags/);
      const tags = screen.getByRole('region', { name: 'Your tags' });
      fireEvent.click(within(tags).getByRole('button', { name: /#tricky/ }));
      fireEvent.click(within(tags).getByRole('button', { name: 'A–Z' }));
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(window.location.search).toBe('?tag=tricky&sort=title');
      expect(push).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      window.history.replaceState(null, '', '/learn/scratch');
    }
  });

  it('honors a new library link while My Scratch is already open', () => {
    addItemTag(taggedId, 'tricky');
    window.history.replaceState(null, '', '/learn/scratch?view=bookmarks');
    render(<ScratchPadContent />);

    act(() => pushAppUrl('/learn/scratch?view=tags&q=binary&tag=tricky&sort=title'));

    const tags = screen.getByRole('region', { name: 'Your tags' });
    expect(within(tags).getByRole<HTMLInputElement>('searchbox').value).toBe('binary');
    expect(
      within(tags)
        .getByRole('button', { name: /#tricky/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(window.location.search).toBe('?q=binary&tag=tricky&sort=title');
  });

  it('opens Tags for an in-place tag link without a view parameter', () => {
    addItemTag(taggedId, 'tricky');
    window.history.replaceState(null, '', '/learn/scratch?view=bookmarks');
    render(<ScratchPadContent />);

    act(() => pushAppUrl('/learn/scratch?tag=tricky'));

    const tags = screen.getByRole('region', { name: 'Your tags' });
    expect(
      within(tags)
        .getByRole('button', { name: /#tricky/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('discards a pending search write when Back restores different marks filters', () => {
    vi.useFakeTimers();
    try {
      window.history.replaceState(null, '', '/learn/scratch?view=bookmarks&q=current');
      render(<ScratchPadContent />);
      const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search bookmarks' });
      fireEvent.change(search, { target: { value: 'unsaved' } });

      act(() => {
        window.history.replaceState(null, '', '/learn/scratch?q=previous');
        window.dispatchEvent(new PopStateEvent('popstate'));
        vi.advanceTimersByTime(300);
      });

      expect(search.value).toBe('previous');
      expect(window.location.search).toBe('?q=previous');
    } finally {
      vi.useRealTimers();
    }
  });

  it('jumps from a row note badge into the Problem notes view, pre-filtered', async () => {
    setBookmarks([savedId]);
    setItemNote(savedId, 'remember the mid overflow');
    render(<ScratchPadContent />);

    openView(/^Bookmarks/);
    const title = staticCatalog.getItem(savedId)!.title;
    fireEvent.click(screen.getByRole('button', { name: `Jump to your note for ${title}` }));
    expect(screen.getByRole('region', { name: 'Problem notes' })).toBeTruthy();
    expect(((await screen.findByLabelText('Search notes')) as HTMLInputElement).value).toBe(title);
  });

  it('offers a library CTA when nothing is marked yet', () => {
    render(<ScratchPadContent />);
    openView(/^Bookmarks/);
    fireEvent.click(screen.getByRole('button', { name: 'Browse the library' }));
    expect(enterBrowse).toHaveBeenCalledOnce();
  });

  it('tombstones the scratch note when its text is deleted, not just via Clear', async () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, 'precious');
    render(<ScratchPadContent />);

    fireEvent.change(await screen.findByRole('textbox', { name: 'Scratch note' }), {
      target: { value: '' },
    });
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('');
    expect(notesSnapshot().notes[SCRATCH_PAD_ITEM_ID]).toBeUndefined();
  });

  it('autosaves the scratch note under the reserved id', async () => {
    render(<ScratchPadContent />);
    const editor = await screen.findByRole('textbox', { name: 'Scratch note' });
    fireEvent.change(editor, { target: { value: 'ship the sweep line writeup' } });
    // Plain text first, for every other notes reader; the block document after it.
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toMatch(
      /^ship the sweep line writeup\n\n<!--scratch-blocks\n/,
    );
  });

  it('clears the scratch note only after the two-step confirm', () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, 'precious');
    render(<ScratchPadContent />);

    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('precious');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm clear' }));
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('');
  });

  it('keeps every library view and pad in the one navigator', () => {
    render(<ScratchPadContent />);

    const library = screen.getByRole('list', { name: 'Library' });
    for (const name of [/^Bookmarks/, /^Tags/, /^Problem notes/]) {
      expect(within(library).getByRole('button', { name })).toBeTruthy();
    }
    // Pads group by type; the account note is selected in the only pane.
    expect(screen.getByRole('list', { name: 'Notes' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Code' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Whiteboards' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^My Notes/, current: true })).toBeTruthy();
    // No second band of sections below the workspace.
    expect(screen.queryByText('What you kept')).toBeNull();
  });

  it('narrows pads by type and by the navigator filter', () => {
    render(<ScratchPadContent />);
    const types = screen.getByRole('group', { name: 'Show scratch types' });

    fireEvent.click(within(types).getByRole('button', { name: /^Code/ }));
    expect(screen.getByRole('button', { name: /^Algorithm Sandbox/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^System Design/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^My Notes/ })).toBeNull();

    fireEvent.click(within(types).getByRole('button', { name: /^All/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter scratches' }), {
      target: { value: 'system' },
    });
    expect(screen.getByRole('button', { name: /^System Design/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Algorithm Sandbox/ })).toBeNull();
    // Library views are never filtered away.
    expect(screen.getByRole('button', { name: /^Bookmarks/ })).toBeTruthy();
  });

  it('opens a view beside a pad and sends navigator picks to the focused pane', () => {
    render(<ScratchPadContent />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Bookmarks to the side' }));

    expect(screen.getByRole('region', { name: 'Pane 1: My Notes' })).toBeTruthy();
    const second = screen.getByRole('region', { name: 'Pane 2: Bookmarks' });
    expect(within(second).getByRole('region', { name: 'Bookmarks' })).toBeTruthy();

    // Pane 2 is focused after opening there: a pick replaces Bookmarks, not the note.
    openView(/^Tags/);
    expect(screen.getByRole('region', { name: 'Pane 1: My Notes' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Pane 2: Tags' })).toBeTruthy();

    // A tab already in a pane is focused, never opened twice.
    openView(/^My Notes/);
    expect(screen.getAllByRole('region', { name: /^Pane \d/ })).toHaveLength(2);
    expect(screen.getByRole('button', { name: /^My Notes/, current: true })).toBeTruthy();
  });

  it('opens Tags for a restored ?tag= and the view a link asks for', () => {
    addItemTag(taggedId, 'tricky');
    window.history.replaceState(null, '', '/learn/scratch?tag=tricky');
    const first = render(<ScratchPadContent />);
    expect(screen.getByRole('region', { name: 'Your tags' })).toBeTruthy();
    first.unmount();

    window.history.replaceState(null, '', '/learn/scratch?view=bookmarks');
    const second = render(<ScratchPadContent />);
    expect(screen.getByRole('region', { name: 'Bookmarks' })).toBeTruthy();
    // The one-shot `view` param does not stay in the address bar.
    expect(window.location.search).toBe('');
    second.unmount();

    const testRuntime = createTestRuntime();
    requestScratchView('notes', testRuntime);
    render(
      <RuntimeProvider runtime={testRuntime}>
        <ScratchPadContent />
      </RuntimeProvider>,
    );
    expect(screen.getByRole('region', { name: 'Problem notes' })).toBeTruthy();
  });

  it('counts in its header what the workspace lists', () => {
    // A bookmark the catalog no longer resolves is not "saved" anywhere visible.
    setBookmarks([savedId, 'no-such-problem']);
    render(<ScratchPadContent />);
    const stats = screen.getByLabelText('Scratch pad totals');
    expect(within(stats).getByText('saved').nextElementSibling?.textContent).toBe('1');
  });

  it('toggles focus mode to tuck away the page header', () => {
    render(<ScratchPadContent />);

    fireEvent.click(screen.getByRole('button', { name: 'Focus mode' }));
    expect(screen.queryByLabelText('Scratch pad totals')).toBeNull();
    // The page keeps its heading for assistive tech.
    expect(screen.getByRole('heading', { level: 1, name: 'My Scratch' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Exit focus mode' }));
    expect(screen.getByLabelText('Scratch pad totals')).toBeTruthy();
  });
});
