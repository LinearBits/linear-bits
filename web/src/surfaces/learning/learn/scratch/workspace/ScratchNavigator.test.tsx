// @vitest-environment happy-dom

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import {
  resetMultiScratchesForTests,
  getMultiScratches,
  getVisitScratchNote,
  getColumnCount,
  getColumnScratchIds,
  getStudioFocus,
  setActiveScratchId,
  setMultiScratchScope,
  createScratch,
} from '@/store/persistence/multiScratchStore';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { ToastProvider } from '@/shell/ToastProvider';
import { scratchViewId } from '@/store/persistence/scratchViews';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { ScratchWorkspace } from './ScratchWorkspace';

const mockAccess = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  pending: false,
  planUnresolved: false,
  needsSignIn: false,
  requireAccount: vi.fn(),
}));
const FREE = { canMark: false, canSave: true, savesToAccount: false };
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => mockAccess,
}));

vi.mock('@/components/code/CodeMirrorEditor', () => ({
  CodeMirrorEditor: ({ value }: { value: string }) => (
    <textarea aria-label="Code editor" value={value} readOnly />
  ),
}));

vi.mock('@/components/shared/TiptapBlockEditor', async () => {
  const blocks = await import('@/store/persistence/scratchNoteBlocks');
  return {
    TiptapBlockNotesEditor: ({ value }: { value: string }) => (
      <textarea aria-label="Scratch note" value={blocks.plainTextFromNoteBlocks(value)} readOnly />
    ),
  };
});

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem: vi.fn(), enterBrowse: vi.fn() }),
  useWorkspaceAppearance: () => ({ theme: 'dark', themePreset: 'default' }),
  useOptionalWorkspaceNavigation: () => null,
}));

vi.mock('../ScratchCommentsPanel', () => ({ ScratchCommentsPanel: () => null }));

vi.mock('@/surfaces/learning/learn/studio/components/runner/runMeter', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/surfaces/learning/learn/studio/components/runner/runMeter')
  >()),
  useRunMeter: () => ({
    metered: false,
    runLocked: false,
    runNeedsSignIn: false,
    quotaLabel: null,
    walletPending: false,
    planUnconfirmed: false,
    planPending: false,
    runCost: null,
    debugCost: null,
    denial: null,
    allowRun: () => true,
    handleDenial: () => false,
    dismiss: () => undefined,
    noteCharged: () => undefined,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>()),
  useCatalogItemAccess: () => ({ state: 'open' }),
}));

function renderWorkspace() {
  return render(
    <ScratchWorkspace
      variant="page"
      accountSyncReady
      onOpenProblem={vi.fn()}
      onOpenRoom={vi.fn()}
      onBrowse={vi.fn()}
    />,
  );
}

/** The navigator's rows, in order. */
function navItems(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-nav-item]'));
}

function openMore() {
  fireEvent.click(screen.getByRole('button', { name: 'More scratch options' }));
}

describe('ScratchNavigator in the scratch workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    setLiveCatalog(staticCatalog, 'static');
    vi.clearAllMocks();
    Object.assign(mockAccess, {
      canMark: true,
      canSave: true,
      savesToAccount: true,
      pending: false,
      planUnresolved: false,
      needsSignIn: false,
    });
  });

  it('lists every pad, grouped by type, and the library views', () => {
    renderWorkspace();
    for (const scratch of getMultiScratches()) {
      expect(screen.getByRole('button', { name: new RegExp(`^${scratch.title}`) })).toBeTruthy();
    }
    expect(screen.getByRole('list', { name: 'Code' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Library' })).toBeTruthy();
    // Exactly one row takes Tab focus: the focused pane's.
    const rows = navItems().filter((row) => row.tabIndex === 0);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.getAttribute('aria-current')).toBe('true');
  });

  it('moves between tabs with the arrow keys across library and pads', () => {
    renderWorkspace();
    const tabs = navItems();
    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(tabs[tabs.length - 1]);
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(tabs[0]);
  });

  it('lets Free learners export a backup of the scratches this browser keeps', () => {
    Object.assign(mockAccess, FREE);
    renderWorkspace();
    openMore();
    const exportItem = screen.getByRole('menuitem', {
      name: 'Export all scratches as backup JSON',
    });
    expect(exportItem.querySelector('.lucide-download')).toBeTruthy();
    expect(exportItem.querySelector('[data-pro-lock]')).toBeNull();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();
    try {
      fireEvent.click(exportItem);
      expect(URL.createObjectURL).toHaveBeenCalled();
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
    expect(mockAccess.requireAccount).not.toHaveBeenCalled();
  });

  it('opens a note template for a Free learner, saved in this browser', () => {
    Object.assign(mockAccess, FREE);
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'New scratch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    fireEvent.click(screen.getByRole('button', { name: /Complexity & Math Notes/i }));
    expect(mockAccess.requireAccount).not.toHaveBeenCalled();
    const created = getMultiScratches().find((item) => item.title === 'Complexity & Math Notes');
    expect(created?.content).toContain('Common Big-O Runtimes');
    expect(getVisitScratchNote(created!.id)).toBe('');
    expect(getColumnScratchIds()[0]).toBe(created!.id);
  });

  it('opens a note template for this visit while the identity is still settling', () => {
    Object.assign(mockAccess, {
      canMark: false,
      canSave: false,
      savesToAccount: false,
      pending: true,
      planUnresolved: true,
    });
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'New scratch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    fireEvent.click(screen.getByRole('button', { name: /Complexity & Math Notes/i }));
    const created = getMultiScratches().find((item) => item.title === 'Complexity & Math Notes');
    expect(created?.content).not.toContain('Common Big-O Runtimes');
    expect(getVisitScratchNote(created!.id)).toContain('Common Big-O Runtimes');
    expect(getColumnScratchIds()[0]).toBe(created!.id);
    expect(mockAccess.requireAccount).not.toHaveBeenCalled();
  });

  it('offers an explicit one-time recovery for old unassigned browser tabs', async () => {
    localStorage.setItem(
      STORAGE_KEYS.MULTI_SCRATCH_STORE,
      JSON.stringify([{ id: 'older-code', title: 'Previous code', content: 'return 42' }]),
    );
    setMultiScratchScope('owner');
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    renderWorkspace();

    fireEvent.click(screen.getByRole('button', { name: 'Recover 1 previous tab' }));
    expect(confirm).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(getMultiScratches().some((scratch) => scratch.id === 'older-code')).toBe(true),
    );
    expect(screen.queryByRole('button', { name: /Recover 1 previous tab/ })).toBeNull();
    vi.unstubAllGlobals();
  });

  it('drops the toast timer when the workspace unmounts', () => {
    vi.useFakeTimers();
    const view = renderWorkspace();
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Algorithm Sandbox/ }), {
      clientX: 120,
      clientY: 80,
    });
    fireEvent.click(screen.getByText('Export scratch file'));
    expect(screen.getByText(/^Exported /)).toBeTruthy();
    view.unmount();
    act(() => {
      vi.runAllTimers();
    });
    vi.useRealTimers();
  });

  it('opens the options menu on right click of a pad, and from its More button', () => {
    renderWorkspace();
    fireEvent.contextMenu(screen.getByRole('button', { name: /^Algorithm Sandbox/ }), {
      clientX: 120,
      clientY: 80,
    });
    expect(screen.getByRole('menu', { name: 'Options for Algorithm Sandbox' })).toBeTruthy();
    expect(screen.getByText('Delete other scratches')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Options for Algorithm Sandbox' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Options for System Design/ }));
    expect(screen.getByRole('menu', { name: /^Options for System Design/ })).toBeTruthy();
  });

  it('renames a pad with F2 and keeps Escape from renaming', () => {
    renderWorkspace();
    const tab = screen.getByRole('button', { name: /^Algorithm Sandbox/ });
    fireEvent.keyDown(tab, { key: 'F2' });
    const input = screen.getByRole('textbox', { name: 'Rename Algorithm Sandbox' });
    fireEvent.change(input, { target: { value: 'Two pointers' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(getMultiScratches().some((s) => s.title === 'Two pointers')).toBe(true);

    fireEvent.doubleClick(screen.getByRole('button', { name: /^Two pointers/ }));
    const again = screen.getByRole('textbox', { name: 'Rename Two pointers' });
    fireEvent.change(again, { target: { value: 'Discarded' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(getMultiScratches().some((s) => s.title === 'Discarded')).toBe(false);
  });

  it('switches between one, two, and three panes and toggles focus mode', () => {
    renderWorkspace();
    expect(getColumnCount()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Two panes' }));
    expect(getColumnCount()).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Three panes' }));
    expect(getColumnCount()).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: 'Single pane' }));
    expect(getColumnCount()).toBe(1);

    expect(getStudioFocus()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Focus mode' }));
    expect(getStudioFocus()).toBe(true);
  });

  it('hides the navigator and remembers that for the next visit', () => {
    const view = renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'Hide navigator' }));
    expect(screen.queryByRole('list', { name: 'Library' })).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.SCRATCH_NAVIGATOR('page'))).toBe('closed');
    view.unmount();

    renderWorkspace();
    expect(screen.queryByRole('list', { name: 'Library' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show navigator' }));
    expect(screen.getByRole('list', { name: 'Library' })).toBeTruthy();
  });

  it('opens a library view to the side of the pad on screen', () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'Open Problem notes to the side' }));
    expect(getColumnScratchIds()).toEqual([getMultiScratches()[0]!.id, scratchViewId('notes')]);
    // The breadcrumb names the focused pane.
    expect(screen.getByText('Pane 2')).toBeTruthy();
  });

  it('surfaces 25 canonical interview stubs and creates a practice scratch', () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'New scratch' }));
    fireEvent.click(screen.getByRole('button', { name: /25 Interview Stubs/i }));

    expect(screen.getByPlaceholderText(/Search 25 patterns & problems…/i)).toBeTruthy();
    expect(screen.getByText('Two Sum II - Input Array Is Sorted')).toBeTruthy();
    expect(screen.getByText('LRU Cache')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /\+ TS/i })[0]!);
    const scratches = getMultiScratches();
    expect(scratches[0]!.problemId).toBe('two-sum-sorted');
    expect(scratches[0]!.content).toContain('function twoSum');
  });

  it('offers backup export and restore from the More menu', () => {
    renderWorkspace();
    openMore();
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export all scratches as backup JSON' }));
    expect(URL.createObjectURL).toHaveBeenCalled();
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;

    openMore();
    expect(
      screen.getByRole('menuitem', { name: 'Import scratches from backup JSON' }),
    ).toBeTruthy();
    expect(screen.getByLabelText(/Upload scratches backup JSON/i)).toBeTruthy();
  });

  it('opens Import Code and imports runnable code into a new pad', async () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /Import Code/i }));
    expect(await screen.findByRole('heading', { name: 'Import Code to Scratch' })).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Paste any solution code here/i), {
      target: {
        value: `
function twoSum(nums: number[], target: number): number[] {
  return [0, 1];
}
`,
      },
    });
    expect(screen.getByRole('heading', { name: /Two Sum/i })).toBeTruthy();
    fireEvent.click(screen.getByText(/Import to Scratch/i));

    const imported = getMultiScratches().find((s) => s.title.includes('Two Sum'));
    expect(imported).toBeDefined();
    expect(imported?.content).not.toContain('runTestSuite');
    expect(imported?.examples?.length).toBeGreaterThan(0);
    expect(imported?.problemId).toBe('prep-arrays-two-sum');
    expect(getColumnScratchIds()[0]).toBe(imported!.id);
  });

  it('never offers to write imported code over a note or whiteboard pad', async () => {
    expect(getMultiScratches()[0]!.type).not.toBe('code');
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /Import Code/i }));
    await screen.findByRole('heading', { name: 'Import Code to Scratch' });
    expect(screen.queryByRole('button', { name: 'Replace Current' })).toBeNull();
  });

  it('offers Replace Current when the focused pane holds code', async () => {
    const code = getMultiScratches().find((s) => s.type === 'code')!;
    act(() => setActiveScratchId(code.id));
    renderWorkspace();
    fireEvent.keyDown(window, { key: 'i', metaKey: true });
    expect(await screen.findByRole('button', { name: 'Replace Current' })).toBeTruthy();
  });

  it('returns focus to the renamed pad and to a neighbour after a delete', async () => {
    renderWorkspace();
    const tab = screen.getByRole('button', { name: /^Algorithm Sandbox/ });
    fireEvent.keyDown(tab, { key: 'F2' });
    const input = screen.getByRole('textbox', { name: 'Rename Algorithm Sandbox' });
    fireEvent.change(input, { target: { value: 'Sliding window' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Sliding window/ })),
    );

    vi.stubGlobal('confirm', () => true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Sliding window' }));
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^System Design/ })),
    );
    vi.unstubAllGlobals();
  });

  it('keeps the arrow keys inside an open menu and Escape on the menu', () => {
    const drawerEscape = vi.fn();
    document.addEventListener('keydown', drawerEscape);
    try {
      renderWorkspace();
      openMore();
      const items = screen.getAllByRole('menuitem');
      expect(document.activeElement).toBe(items[0]);
      fireEvent.keyDown(items[0]!, { key: 'ArrowDown' });
      expect(document.activeElement).toBe(items[1]);
      fireEvent.keyDown(items[1]!, { key: 'ArrowUp' });
      fireEvent.keyDown(items[0]!, { key: 'ArrowUp' });
      expect(document.activeElement).toBe(items[items.length - 1]);

      fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      expect(screen.queryByRole('menu', { name: 'Scratch workspace options' })).toBeNull();
      // The menu took this Escape; a drawer listening on the document never saw it.
      expect(
        drawerEscape.mock.calls.some(([event]) => (event as KeyboardEvent).key === 'Escape'),
      ).toBe(false);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'More scratch options' }),
      );
    } finally {
      document.removeEventListener('keydown', drawerEscape);
    }
  });

  it('closes a pane’s switch menu on Escape and hands focus back to its button', () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'Two panes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch tab in pane 2' }));
    const menu = screen.getByRole('menu', { name: 'Show in pane 2' });
    expect(menu.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Show in pane 2' })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Switch tab in pane 2' }),
    );
  });

  it('lets a closed pane take its focus with it', () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'Open Bookmarks to the side' }));
    expect(screen.getByText('Pane 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close pane 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Three panes' }));
    // Pane 1 is focused again, so a pick from the navigator lands there.
    fireEvent.click(screen.getByRole('button', { name: /^Tags/ }));
    expect(getColumnScratchIds()[0]).toBe(scratchViewId('tags'));
  });

  it('moves a pad only among pads of its own type', () => {
    const second = createScratch({ title: 'Second code', type: 'code' });
    act(() => setActiveScratchId(getMultiScratches().find((s) => s.title === 'My Notes')!.id));
    renderWorkspace();
    const codeList = () =>
      within(screen.getByRole('list', { name: 'Code' }))
        .getAllByRole('button')
        .filter((button) => button.hasAttribute('data-nav-item'))
        .map((button) => button.textContent);
    expect(codeList()[0]).toContain('Second code');

    // The first code pad cannot move up past the notes group.
    const before = getMultiScratches().map((s) => s.id);
    fireEvent.keyDown(screen.getByRole('button', { name: /^Second code/ }), {
      key: 'ArrowUp',
      altKey: true,
    });
    expect(getMultiScratches().map((s) => s.id)).toEqual(before);

    fireEvent.keyDown(screen.getByRole('button', { name: /^Second code/ }), {
      key: 'ArrowDown',
      altKey: true,
    });
    expect(codeList()[1]).toContain('Second code');
    expect(second.id).toBeTruthy();
  });

  it('opens a pad’s options from the keyboard and hands focus back on Escape', async () => {
    renderWorkspace();
    const row = screen.getByRole('button', { name: /^Algorithm Sandbox/ });
    row.focus();
    fireEvent.keyDown(row, { key: 'ContextMenu' });
    const menu = screen.getByRole('menu', { name: 'Options for Algorithm Sandbox' });
    await vi.waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Options for Algorithm Sandbox' })).toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: /^Algorithm Sandbox/ }),
      ),
    );
  });

  it('opens a new pad in the pane the learner is working in', () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'Open Bookmarks to the side' }));
    const [first] = getColumnScratchIds();
    fireEvent.click(screen.getByRole('button', { name: 'New scratch' }));
    fireEvent.click(screen.getByRole('button', { name: /Python Playground/ }));
    const created = getMultiScratches()[0]!;
    expect(getColumnScratchIds()).toEqual([first, created.id]);
  });

  it('finds pads across language and title and opens the first match by keyboard', () => {
    const pad = createScratch({ title: 'Tree Walk', codeLang: 'python' });
    const other = createScratch({ title: 'Tree Walk', codeLang: 'go' });
    renderWorkspace();
    const search = screen.getByRole('searchbox', { name: 'Filter scratches' });
    fireEvent.change(search, { target: { value: 'python walk' } });
    expect(screen.getByRole('button', { name: /^Tree Walk/ })).toBeTruthy();
    fireEvent.keyDown(search, { key: 'Enter', shiftKey: true });
    expect(getColumnScratchIds()).toEqual([other.id, pad.id]);
    fireEvent.change(search, { target: { value: 'java sandbox' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(getColumnScratchIds()).toContain(
      getMultiScratches().find((item) => item.title === 'Algorithm Sandbox')!.id,
    );
  });

  it('focuses the navigator filter with /', () => {
    renderWorkspace();
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: 'Filter scratches' }),
    );
    expect(
      within(screen.getByRole('navigation', { name: 'Scratch navigator' })).getByRole('searchbox'),
    ).toBe(document.activeElement);
  });
});

describe('saving a pad as a template', () => {
  // Loaded on demand; a cold import on a busy machine outlasts the default wait.
  beforeAll(async () => {
    await import('../templates/SaveScratchTemplate');
  }, 60_000);

  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    resetTemplateLibrariesForTests();
    setLiveCatalog(staticCatalog, 'static');
    Object.assign(mockAccess, FREE, { planUnresolved: false, needsSignIn: false });
  });

  const openSave = (title: string) => {
    fireEvent.contextMenu(screen.getByRole('button', { name: new RegExp(`^${title}`) }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Save as template' }));
  };

  it('keeps the code and leaves the pad as it is', async () => {
    const pad = createScratch({
      title: 'Heap drill',
      type: 'code',
      codeLang: 'python',
      content: 'import heapq',
      tags: ['heap'],
    });
    renderWorkspace();
    openSave('Heap drill');
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'Heap start' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save template' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(templateLibrary('learn', 'scratch').getState().items[0]).toMatchObject({
      title: 'Heap start',
      category: 'code',
      payload: { title: 'Heap drill', codeLang: 'python', content: 'import heapq', tags: ['heap'] },
    });
    expect(getMultiScratches().find((item) => item.id === pad.id)?.content).toBe('import heapq');
  });

  it('says why a pad that is too large is not saved', async () => {
    createScratch({ title: 'Long log', type: 'code', content: 'x'.repeat(30_000) });
    render(
      <ToastProvider>
        <ScratchWorkspace
          variant="page"
          accountSyncReady
          onOpenProblem={vi.fn()}
          onOpenRoom={vi.fn()}
          onBrowse={vi.fn()}
        />
      </ToastProvider>,
    );
    openSave('Long log');
    expect(await screen.findByText(/times the size a template can hold/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
