// @vitest-environment happy-dom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { setBookmarks } from '@/store/persistence/bookmarks';
import { resetProblemTagsForTests } from '@/store/persistence/problemTags';
import {
  resetMultiScratchesForTests,
  getMultiScratches,
} from '@/store/persistence/multiScratchStore';
import { ScratchPadContent } from './ScratchPadContent';
import { QuickScratchDrawer } from './drawer/QuickScratchDrawer';
import { openQuickScratch, resetQuickScratchForTests } from '@/store/learn/quickScratchStore';

// Mock CodeMirror to avoid heavy editor initialization in jsdom
vi.mock('@/components/code/CodeMirrorEditor', () => ({
  CodeMirrorEditor: ({ value, onChange }: { value: string; onChange?: (v: string) => void }) => (
    <div data-testid="mock-codemirror">
      <textarea
        aria-label="Code editor"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </div>
  ),
}));

vi.mock('@/surfaces/career/interview/board/NativeWhiteboardSurface', () => ({
  NativeWhiteboardSurface: () => <div data-testid="mock-whiteboard">Native Whiteboard Canvas</div>,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    configured: true,
    loading: false,
    authUnavailable: false,
    isAnonymous: false,
    profile: { id: 'learner-1', plan_id: 'pro', subscription_status: 'active' },
  }),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared/billing/EntitlementsProvider')>()),
  useOptionalEntitlements: () => null,
}));

const openProblem = vi.fn();
const enterBrowse = vi.fn();
const enterScratch = vi.fn();
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem, enterBrowse, enterScratch }),
  useWorkspaceAppearance: () => ({ theme: 'dark', themePreset: 'default' }),
  useOptionalWorkspaceNavigation: () => ({
    openProblem,
    enterBrowse,
    enterScratch,
    route: 'scratch',
  }),
}));

vi.mock('./ScratchCommentsPanel', () => ({ ScratchCommentsPanel: () => null }));
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess: vi.fn() }),
}));

vi.mock('@/lib/run', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/run')>();
  return {
    ...actual,
    useRunnableLang: (lang?: string) => ({
      runnable: false,
      disabledReason: `Code execution for ${lang === 'typescript' ? 'TypeScript' : (lang ?? 'this language')} is unavailable here. You can still edit and study the solution.`,
    }),
  };
});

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

// A code tab carries the wallet's Run controls; this suite is about tabs.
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

describe('ScratchPadContent Multi-Mode & Tabs', () => {
  beforeEach(() => {
    localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
    setBookmarks([]);
    resetProblemTagsForTests();
    resetMultiScratchesForTests();
    resetQuickScratchForTests();
  });

  it('renders scratch tabs and switches between Note, Code, and Whiteboard', async () => {
    render(<ScratchPadContent />);

    // Initially in Note mode (default-scratch-note)
    expect(await screen.findByRole('textbox', { name: 'Scratch note' })).toBeTruthy();

    // Click on Algorithm Sandbox tab
    const algoTab = screen.getByRole('button', { name: /^Algorithm Sandbox/i });
    fireEvent.click(algoTab);

    // Now in Code mode
    expect(await screen.findByTestId('mock-codemirror')).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: /Code execution for java is unavailable here/i })
        .hasAttribute('disabled'),
    ).toBe(true);
    expect(screen.getByRole('region', { name: 'Scratch runner' })).toBeTruthy();

    // Click on System Design tab
    const whiteboardTab = screen.getByRole('button', { name: /^System Design/i });
    fireEvent.click(whiteboardTab);

    // Now in Whiteboard mode
    expect(await screen.findByTestId(/mock-(whiteboard|excalidraw)/)).toBeTruthy();
  });

  it('allows creating a new scratch from the templates dropdown', async () => {
    render(<ScratchPadContent />);

    // The navigator's "+" opens the New menu.
    const newBtn = screen.getByRole('button', { name: 'New scratch' });
    fireEvent.click(newBtn);

    // Select Python Playground
    const pythonItems = screen.getAllByRole('button', { name: /Python Playground/i });
    fireEvent.click(pythonItems[0]!);

    // Active scratch should now be Python Playground
    expect(await screen.findByTestId('mock-codemirror')).toBeTruthy();
    const activeTabs = screen.getAllByRole('button', { current: true });
    expect(activeTabs.some((t) => t.textContent?.includes('Python Playground'))).toBe(true);
  });

  it('duplicates the active scratch when duplicate button is clicked', () => {
    render(<ScratchPadContent />);

    const countBefore = getMultiScratches().length;
    const dupBtn = screen.getByTitle('Duplicate scratch');
    fireEvent.click(dupBtn);

    expect(getMultiScratches().length).toBe(countBefore + 1);
  });

  it('opens QuickScratchDrawer with problem scratch when openQuickScratch is called', () => {
    render(
      <div>
        <QuickScratchDrawer />
      </div>,
    );

    // Drawer is closed initially
    expect(screen.queryByTestId('quick-scratch-drawer')).toBeNull();

    // Open quick scratch for Two Sum
    act(() => {
      openQuickScratch({ problemId: 'two-sum', problemTitle: 'Two Sum' });
    });

    // Drawer is open
    expect(screen.getByTestId('quick-scratch-drawer')).toBeTruthy();
    expect(screen.getByText(/Two Sum · Scratch/i)).toBeTruthy();
  });
});
