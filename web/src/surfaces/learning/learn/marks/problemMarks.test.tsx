// @vitest-environment happy-dom

import { Profiler, type ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({
  value: null as null | {
    userId: string | null;
    isAnonymous: boolean;
    loading?: boolean;
    configured?: boolean;
    profile?: { id: string; plan_id: string; subscription_status: string };
  },
}));
const openAuthDialog = vi.hoisted(() => vi.fn());
const openUpgrade = vi.hoisted(() => vi.fn());

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authState.value,
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: openUpgrade }),
}));

/** The autotag hook: what the editor asked about and what it offers. */
const topicTags = vi.hoisted(() => ({
  current: [] as string[],
  calls: [] as {
    doc: unknown;
    exclude: readonly string[] | undefined;
    limit: number | undefined;
  }[],
}));
vi.mock('@/hooks/useAutotagSuggestions', () => ({
  useAutotagSuggestions: (
    doc: unknown,
    options: { exclude?: readonly string[]; limit?: number } = {},
  ) => {
    topicTags.calls.push({ doc, exclude: options.exclude, limit: options.limit });
    return topicTags.current;
  },
}));

import { bookmarksSnapshot, setBookmarks, toggleBookmark } from '@/store/persistence/bookmarks';
import {
  MAX_TAGS_PER_ITEM,
  resetProblemTagsForTests,
  setItemTags,
  tagsForItem,
} from '@/store/persistence/problemTags';
import {
  createStudyList,
  resetStudyListsForTests,
  toggleStudyListItem,
} from '@/store/persistence/studyLists';
import { ProblemListPickerPopover } from './ProblemListPickerPopover';
import { ProblemSaveButton } from './ProblemSaveButton';
import { ProblemTagChips } from './ProblemTagChips';
import { ProblemTagsButton } from './ProblemTagsButton';
import { ProblemTagsEditor } from './ProblemTagsEditor';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
const itemId = 'two-sum-sorted';

function guestAuth() {
  authState.value = { userId: 'guest-1', isAnonymous: true, loading: false, configured: true };
}

function signedInAuth() {
  authState.value = {
    userId: 'learner-1',
    isAnonymous: false,
    loading: false,
    configured: true,
    profile: { id: 'learner-1', plan_id: 'pro', subscription_status: 'active' },
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  setBookmarks([]);
  resetProblemTagsForTests();
  resetStudyListsForTests();
  authState.value = null;
  flagsOff.clear();
  openAuthDialog.mockReset();
  openUpgrade.mockReset();
});

describe('problem marks flag', () => {
  it('hides Save and Tags while problem marks are switched off, keeping stored marks', () => {
    signedInAuth();
    toggleBookmark(itemId);
    setItemTags(itemId, ['graphs']);
    const on = render(
      <>
        <ProblemSaveButton itemId={itemId} />
        <ProblemTagsButton itemId={itemId} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Remove from saved problems' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tags (1)' })).toBeTruthy();
    on.unmount();

    flagsOff.add('problem_marks');
    const { container } = render(
      <>
        <ProblemSaveButton itemId={itemId} />
        <ProblemTagsButton itemId={itemId} />
      </>,
    );
    expect(container.innerHTML).toBe('');
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(tagsForItem(itemId)).toEqual(['graphs']);
  });
});

describe('ProblemSaveButton', () => {
  it('renders the labeled masthead chip', () => {
    signedInAuth();
    render(<ProblemSaveButton itemId={itemId} variant="masthead" />);
    const button = screen.getByRole('button', { name: /save problem for later/i });
    expect(button.classList.contains('orb-tool--label')).toBe(true);
    expect(button.textContent).toContain('Save');
  });

  it('toggles the bookmark and announces its pressed state', () => {
    render(<ProblemSaveButton itemId={itemId} />);
    const button = screen.getByRole('button', { name: /save problem for later/i });
    expect(button.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(button);
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(
      screen
        .getByRole('button', { name: /remove from saved problems/i })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /remove from saved problems/i }));
    expect(bookmarksSnapshot().itemIds).toEqual([]);
  });

  it('does not let a row save bubble into the row navigation', () => {
    let rowClicks = 0;
    render(
      <div onClick={() => (rowClicks += 1)}>
        <ProblemSaveButton itemId={itemId} variant="row" />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: /save problem for later/i }));
    expect(rowClicks).toBe(0);
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
  });

  it('renders the float variant bare so the card corner stays its anchor', () => {
    const { container } = render(<ProblemSaveButton itemId={itemId} variant="float" />);
    // No Tooltip wrapper: the button must be the root, not a position:relative span.
    expect((container.firstElementChild as HTMLElement).tagName).toBe('BUTTON');
    expect(container.querySelector('.design-tooltip')).toBeNull();
  });

  it('saves locally for a guest without opening the sign-in sheet', () => {
    guestAuth();
    render(<ProblemSaveButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /save problem for later/i }));
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('keeps local saves when auth is unconfigured', () => {
    authState.value = { userId: null, isAnonymous: true, loading: false, configured: false };
    render(<ProblemSaveButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /save problem for later/i }));
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('saves for a signed-in learner without opening the sign-in sheet', () => {
    signedInAuth();
    render(<ProblemSaveButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /save problem for later/i }));
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('shows a guest the bookmark they already saved on this device', () => {
    guestAuth();
    setBookmarks([itemId]);
    render(<ProblemSaveButton itemId={itemId} />);
    expect(
      screen
        .getByRole('button', { name: /remove from saved problems/i })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('saves for a signed-in Free learner without the Pro upsell', () => {
    signedInAuth();
    authState.value!.profile!.plan_id = 'free';
    render(<ProblemSaveButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /save problem for later/i }));
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(openUpgrade).not.toHaveBeenCalled();
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('saves locally while the session is still settling', () => {
    authState.value = { userId: null, isAnonymous: true, loading: true };
    render(<ProblemSaveButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /save problem for later/i }));
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('hides saved state and blocks writes while an unconfigured auth boot is pending', () => {
    setBookmarks([itemId]);
    authState.value = { userId: null, isAnonymous: true, loading: true, configured: false };
    render(<ProblemSaveButton itemId={itemId} />);
    const button = screen.getByRole('button', { name: /sign in to save this problem/i });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button);
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('keeps prior-account marks hidden while auth is unavailable on cold boot', () => {
    setBookmarks([itemId]);
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    authState.value = { userId: null, isAnonymous: true, loading: false, configured: false };
    render(<ProblemSaveButton itemId={itemId} />);
    const button = screen.getByRole('button', { name: /sign in to save this problem/i });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button);
    expect(bookmarksSnapshot().itemIds).toEqual([itemId]);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });
});

describe('ProblemTagsButton', () => {
  it('renders the labeled masthead chip', () => {
    signedInAuth();
    render(<ProblemTagsButton itemId={itemId} variant="masthead" />);
    const button = screen.getByRole('button', { name: /tag this problem/i });
    expect(button.classList.contains('orb-tool--label')).toBe(true);
    expect(button.textContent).toContain('Tags');
  });

  it('opens the editor for a signed-in learner', () => {
    signedInAuth();
    render(<ProblemTagsButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /tag this problem/i }));
    expect(screen.getByRole('dialog', { name: 'Problem tags' })).toBeTruthy();
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('stays open when focusing the field scrolls without moving', () => {
    signedInAuth();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function scrollIntoView() {
      document.dispatchEvent(new Event('scroll'));
    };
    try {
      render(<ProblemTagsButton itemId={itemId} />);
      fireEvent.click(screen.getByRole('button', { name: /tag this problem/i }));
      expect(screen.getByRole('dialog', { name: 'Problem tags' })).toBeTruthy();
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('closes the editor when the page actually scrolls', () => {
    signedInAuth();
    render(<ProblemTagsButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /tag this problem/i }));
    const previous = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => 80 });
    try {
      fireEvent.scroll(document);
      expect(screen.queryByRole('dialog', { name: 'Problem tags' })).toBeNull();
    } finally {
      if (previous) Object.defineProperty(window, 'scrollY', previous);
      else Reflect.deleteProperty(window, 'scrollY');
    }
  });

  it('closes the editor and drops its draft when the problem changes', () => {
    signedInAuth();
    const { rerender } = render(<ProblemTagsButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /tag this problem/i }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a tag' }), {
      target: { value: 'old problem' },
    });

    rerender(<ProblemTagsButton itemId="binary-search" />);
    expect(screen.queryByRole('dialog', { name: 'Problem tags' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /tag this problem/i }));
    const input = screen.getByRole('textbox', { name: 'Add a tag' }) as HTMLInputElement;
    expect(input.value).toBe('');
    expect(tagsForItem('binary-search')).toEqual([]);
  });

  it('opens the editor for a guest and keeps the tag on this device', () => {
    guestAuth();
    render(<ProblemTagsButton itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: /tag this problem/i }));
    expect(screen.getByRole('dialog', { name: 'Problem tags' })).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a tag' }), {
      target: { value: 'tricky' },
    });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Add a tag' }), { key: 'Enter' });
    expect(tagsForItem(itemId)).toEqual(['tricky']);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });
});

describe('per-row mark readers', () => {
  // Rows mount by the dozen in the library tree and the sidebar; a mark edit on
  // one problem must not re-render every other row's buttons.
  function counted(id: string, counts: Record<string, number>, node: ReactNode) {
    return (
      <Profiler id={id} onRender={() => (counts[id] = (counts[id] ?? 0) + 1)}>
        {node}
      </Profiler>
    );
  }

  it('re-render only the save button whose item was toggled', () => {
    const counts: Record<string, number> = {};
    render(
      <>
        {counted('toggled', counts, <ProblemSaveButton itemId={itemId} />)}
        {counted('other', counts, <ProblemSaveButton itemId="binary-search" />)}
      </>,
    );
    const before = { ...counts };

    act(() => toggleBookmark(itemId));
    expect(counts.toggled).toBeGreaterThan(before.toggled ?? 0);
    expect(counts.other).toBe(before.other);
  });

  it('re-render only the chips and tag button of the retagged item', () => {
    setItemTags('binary-search', ['sorted']);
    const counts: Record<string, number> = {};
    render(
      <>
        {counted('chips', counts, <ProblemTagChips itemId={itemId} />)}
        {counted('button', counts, <ProblemTagsButton itemId={itemId} />)}
        {counted('otherChips', counts, <ProblemTagChips itemId="binary-search" />)}
        {counted('otherButton', counts, <ProblemTagsButton itemId="binary-search" />)}
      </>,
    );
    const before = { ...counts };

    act(() => setItemTags(itemId, ['tricky']));
    expect(counts.chips).toBeGreaterThan(before.chips ?? 0);
    expect(counts.button).toBeGreaterThan(before.button ?? 0);
    expect(counts.otherChips).toBe(before.otherChips);
    expect(counts.otherButton).toBe(before.otherButton);
  });

  it('searches list descriptions and narrows the picker to lists containing this problem', async () => {
    await createStudyList({ title: 'Warm up', description: 'Arrays', itemIds: [itemId] });
    await createStudyList({ title: 'Review', description: 'Graphs', itemIds: [] });
    render(<ProblemListPickerPopover itemId={itemId} />);
    fireEvent.click(screen.getByRole('button', { name: 'In 1 list — manage lists' }));
    const search = screen.getByRole('searchbox', { name: 'Search study lists' });
    fireEvent.change(search, { target: { value: 'graphs' } });
    expect(screen.getByText('Review')).toBeTruthy();
    expect(screen.queryByText('Warm up')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'In list (1)' }));
    expect(screen.getByText('No matching lists.')).toBeTruthy();
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getByText('Warm up')).toBeTruthy();
    expect(screen.queryByText('Review')).toBeNull();
  });

  it('keeps closed ProblemListPickerPopover rows lazy and re-renders only the toggled item', async () => {
    const list = await createStudyList({ title: 'Blind 75', itemIds: [] });
    expect(list).not.toBeNull();
    const counts: Record<string, number> = {};
    render(
      <>
        {counted('toggled', counts, <ProblemListPickerPopover itemId={itemId} />)}
        {counted('other', counts, <ProblemListPickerPopover itemId="binary-search" />)}
      </>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    const before = { ...counts };

    await act(async () => {
      await toggleStudyListItem(list!.id, itemId, 'toggle');
    });
    expect(counts.toggled).toBeGreaterThan(before.toggled ?? 0);
    expect(counts.other).toBe(before.other);
    expect(screen.getByRole('button', { name: 'In 1 list — manage lists' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'In 1 list — manage lists' }));
    expect(screen.getByRole('dialog', { name: /save to study list/i })).toBeTruthy();
  });
});

describe('ProblemTagsEditor', () => {
  it('hides the My Scratch pointer without a workspace provider', () => {
    // Provider-less hosts (and the scratch page itself, via the route guard)
    // must not render a dead or self-referential link.
    render(<ProblemTagsEditor itemId={itemId} />);
    expect(screen.queryByRole('button', { name: /collected in my scratch/i })).toBeNull();
  });

  it('adds tags on Enter and comma, canonicalized', () => {
    render(<ProblemTagsEditor itemId={itemId} />);
    const input = screen.getByRole('textbox', { name: /add a tag/i });

    fireEvent.change(input, { target: { value: '  #Tricky ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(tagsForItem(itemId)).toEqual(['tricky']);

    // A trailing comma commits without waiting for Enter.
    fireEvent.change(input, { target: { value: 'Two  Pointers,' } });
    expect(tagsForItem(itemId)).toEqual(['tricky', 'two pointers']);
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('splits a pasted comma list into tags and keeps the unfinished tail as the draft', () => {
    render(<ProblemTagsEditor itemId={itemId} />);
    const input = screen.getByRole('textbox', { name: /add a tag/i }) as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'graph, dp, bf' } });
    expect(tagsForItem(itemId)).toEqual(['graph', 'dp']);
    expect(input.value).toBe('bf');

    fireEvent.change(input, { target: { value: 'bfs, onsite' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(tagsForItem(itemId)).toEqual(['graph', 'dp', 'bfs', 'onsite']);
    expect(input.value).toBe('');
  });

  it('accepts multi-tag comma pastes longer than 24 characters and prevents blur on suggestion mouseDown', () => {
    setItemTags('other-problem', ['sliding-window']);
    render(<ProblemTagsEditor itemId={itemId} />);
    const input = screen.getByRole('textbox', { name: /add a tag/i }) as HTMLInputElement;
    expect(input.getAttribute('maxlength')).toBeNull();

    fireEvent.change(input, {
      target: { value: 'dynamic-programming, monotonic-stack, two-p' },
    });
    expect(tagsForItem(itemId)).toEqual(['dynamic-programming', 'monotonic-stack']);
    expect(input.value).toBe('two-p');

    const suggestion = screen.getByRole('button', { name: 'Add tag sliding-window' });
    const mouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    suggestion.dispatchEvent(mouseDown);
    expect(mouseDown.defaultPrevented).toBe(true);
    fireEvent.click(suggestion);
    expect(tagsForItem(itemId)).toEqual([
      'dynamic-programming',
      'monotonic-stack',
      'sliding-window',
    ]);
    expect(input.value).toBe('two-p');
  });

  it('keeps text that is not a valid tag in the field instead of clearing it', () => {
    render(<ProblemTagsEditor itemId={itemId} />);
    const input = screen.getByRole('textbox', { name: /add a tag/i }) as HTMLInputElement;

    fireEvent.change(input, { target: { value: '###' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(tagsForItem(itemId)).toEqual([]);
    expect(input.value).toBe('###');
  });

  it('removes via the chip button and pops the last tag on empty Backspace', () => {
    setItemTags(itemId, ['tricky', 'revisit']);
    render(<ProblemTagsEditor itemId={itemId} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remove tag tricky' }));
    expect(tagsForItem(itemId)).toEqual(['revisit']);

    fireEvent.keyDown(screen.getByRole('textbox', { name: /add a tag/i }), { key: 'Backspace' });
    expect(tagsForItem(itemId)).toEqual([]);
  });

  it('hands the focus to the next chip, then the input, as focused chips are removed', () => {
    setItemTags(itemId, ['tricky', 'revisit']);
    render(<ProblemTagsEditor itemId={itemId} />);

    const first = screen.getByRole('button', { name: 'Remove tag tricky' });
    first.focus();
    fireEvent.click(first);
    expect(tagsForItem(itemId)).toEqual(['revisit']);
    const next = screen.getByRole('button', { name: 'Remove tag revisit' });
    expect(document.activeElement).toBe(next);

    fireEvent.click(next);
    expect(tagsForItem(itemId)).toEqual([]);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /add a tag/i }));
  });

  it('hands the focus along the suggestions, then to the input, as focused ones are added', () => {
    setItemTags('other-problem', ['graph', 'dp']);
    render(<ProblemTagsEditor itemId={itemId} />);

    const graph = screen.getByRole('button', { name: 'Add tag graph' });
    graph.focus();
    fireEvent.click(graph);
    expect(tagsForItem(itemId)).toEqual(['graph']);
    const dp = screen.getByRole('button', { name: 'Add tag dp' });
    expect(document.activeElement).toBe(dp);

    fireEvent.click(dp);
    expect(tagsForItem(itemId)).toEqual(['graph', 'dp']);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /add a tag/i }));
  });

  it('hands the focus to the input when a suggestion fills the last free slot', () => {
    setItemTags(
      itemId,
      Array.from({ length: MAX_TAGS_PER_ITEM - 1 }, (_, i) => `tag-${i}`),
    );
    setItemTags('other-problem', ['graph', 'dp']);
    render(<ProblemTagsEditor itemId={itemId} />);

    const graph = screen.getByRole('button', { name: 'Add tag graph' });
    graph.focus();
    fireEvent.click(graph);
    expect(screen.queryByRole('button', { name: 'Add tag dp' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /add a tag/i }));
  });

  it('offers other problems’ tags as one-tap suggestions', () => {
    setItemTags('other-problem', ['graph']);
    render(<ProblemTagsEditor itemId={itemId} />);

    fireEvent.click(screen.getByRole('button', { name: 'Add tag graph' }));
    expect(tagsForItem(itemId)).toEqual(['graph']);
    // Now on this item, it is no longer suggested.
    expect(screen.queryByRole('button', { name: 'Add tag graph' })).toBeNull();
  });

  it('offers model topic tags as labelled one-click suggestions, never adding them itself', () => {
    topicTags.current = ['two-pointers', 'array'];
    setItemTags('other-problem', ['array', 'graph']);
    setLiveCatalog(staticCatalog, 'static');
    render(<ProblemTagsEditor itemId={itemId} />);

    const asked = topicTags.calls.at(-1);
    expect(asked?.limit).toBe(3);
    expect(asked?.doc).toMatchObject({ title: expect.stringMatching(/two sum/i) });
    expect(tagsForItem(itemId)).toEqual([]);

    const suggested = screen.getByRole('group', { name: 'Suggested topic tags' });
    expect(suggested.textContent).toContain('Suggested');
    // A model tag the learner also uses elsewhere is offered once, in the model row.
    expect(screen.queryByRole('button', { name: 'Add tag array' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add tag graph' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add suggested tag two-pointers' }));
    expect(tagsForItem(itemId)).toEqual(['two-pointers']);
    expect(topicTags.calls.at(-1)?.exclude).toEqual(['two-pointers']);
    topicTags.current = [];
    resetLiveCatalogForTests();
  });

  it('shows no suggested row when the model has nothing to offer', () => {
    topicTags.current = [];
    render(<ProblemTagsEditor itemId={itemId} />);
    expect(screen.queryByRole('group', { name: 'Suggested topic tags' })).toBeNull();
  });

  it('turns the input off at the per-item cap', () => {
    setItemTags(
      itemId,
      Array.from({ length: MAX_TAGS_PER_ITEM }, (_, i) => `tag-${i}`),
    );
    render(<ProblemTagsEditor itemId={itemId} />);
    const input = screen.getByRole('textbox', { name: /add a tag/i }) as HTMLInputElement;
    expect(input.readOnly).toBe(true);
    expect(input.getAttribute('aria-disabled')).toBe('true');
    expect(input.placeholder).toMatch(/limit/i);
  });

  it('keeps the focus in the input when Enter adds the last allowed tag', () => {
    setItemTags(
      itemId,
      Array.from({ length: MAX_TAGS_PER_ITEM - 1 }, (_, i) => `tag-${i}`),
    );
    render(<ProblemTagsEditor itemId={itemId} />);
    const input = screen.getByRole('textbox', { name: /add a tag/i }) as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: 'last' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText(`${MAX_TAGS_PER_ITEM}/${MAX_TAGS_PER_ITEM}`)).toBeTruthy();
    // `disabled` would drop the focus to <body> here.
    expect(input.disabled).toBe(false);
    expect(input.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(input);
    // Backspace on the capped field still takes the last tag back off.
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(screen.getByText(`${MAX_TAGS_PER_ITEM - 1}/${MAX_TAGS_PER_ITEM}`)).toBeTruthy();
    expect(input.readOnly).toBe(false);
  });
});

describe('ProblemTagChips', () => {
  it('shows the first tags and folds the rest into a +n marker', () => {
    setItemTags(itemId, ['one', 'two', 'three', 'four']);
    render(<ProblemTagChips itemId={itemId} max={2} />);

    expect(screen.getByText('one')).toBeTruthy();
    expect(screen.getByText('two')).toBeTruthy();
    expect(screen.queryByText('three')).toBeNull();
    expect(screen.getByText('+2')).toBeTruthy();
  });

  it('renders nothing for an untagged problem', () => {
    const { container } = render(<ProblemTagChips itemId={itemId} />);
    expect(container.firstElementChild).toBeNull();
  });

  it('shows leftover guest tags before an account is present', () => {
    guestAuth();
    setItemTags(itemId, ['tricky']);
    render(<ProblemTagChips itemId={itemId} />);
    expect(screen.getByText('tricky')).toBeTruthy();
  });
});
