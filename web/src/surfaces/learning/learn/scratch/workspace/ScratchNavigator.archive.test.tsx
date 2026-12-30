// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import {
  resetMultiScratchesForTests,
  getColumnScratchIds,
  getScratch,
} from '@/store/persistence/multiScratchStore';
import { ScratchWorkspace } from './ScratchWorkspace';

const mockAccess = vi.hoisted(() => ({
  canMark: true,
  planUnresolved: false,
  needsSignIn: false,
  requireAccount: vi.fn(),
}));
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

const SANDBOX = 'starter-algorithm-sandbox';

describe('ScratchNavigator archive', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    setLiveCatalog(staticCatalog, 'static');
    vi.clearAllMocks();
    mockAccess.canMark = true;
  });

  it('keeps archived pads off the working list and restores them from Archived', () => {
    renderWorkspace();
    const title = getScratch(SANDBOX)!.title;
    expect(screen.queryByTestId('scratch-filter-archived')).toBeNull();
    expect(screen.queryByTestId('archive-scratch-default-scratch-note')).toBeNull();

    fireEvent.click(screen.getByTestId(`archive-scratch-${SANDBOX}`));
    expect(getScratch(SANDBOX)?.archived).toBe(true);
    expect(screen.queryByRole('button', { name: new RegExp(`^${title}`) })).toBeNull();

    const archivedFilter = screen.getByTestId('scratch-filter-archived');
    expect(archivedFilter.textContent).toContain('1');
    fireEvent.click(archivedFilter);
    expect(screen.getByRole('button', { name: new RegExp(`^${title}`) })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^My Notes/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: `Restore ${title}` }));
    expect(getScratch(SANDBOX)?.archived).toBeUndefined();
    expect(screen.getByText('No archived pads.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('scratch-filter-archived'));
    expect(screen.getByRole('button', { name: new RegExp(`^${title}`) })).toBeTruthy();
    expect(screen.queryByTestId('scratch-filter-archived')).toBeNull();
  });

  it('switches the open tab away from a pad when it is archived', () => {
    renderWorkspace();
    fireEvent.click(
      screen.getByRole('button', { name: new RegExp(`^${getScratch(SANDBOX)!.title}`) }),
    );
    expect(getColumnScratchIds()[0]).toBe(SANDBOX);
    fireEvent.click(screen.getByTestId(`archive-scratch-${SANDBOX}`));
    expect(getColumnScratchIds()).not.toContain(SANDBOX);
    expect(getColumnScratchIds()).toHaveLength(1);
  });

  it('archives from the tab context menu, which My Notes does not offer', () => {
    renderWorkspace();
    const title = getScratch(SANDBOX)!.title;
    fireEvent.contextMenu(screen.getByRole('button', { name: new RegExp(`^${title}`) }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(getScratch(SANDBOX)?.archived).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.contextMenu(screen.getByRole('button', { name: /^My Notes/ }));
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).toBeNull();
  });
});
