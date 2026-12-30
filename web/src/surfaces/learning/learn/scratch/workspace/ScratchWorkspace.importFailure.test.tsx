// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { resetMultiScratchesForTests } from '@/store/persistence/multiScratchStore';
import { ScratchWorkspace } from './ScratchWorkspace';

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    canMark: true,
    planUnresolved: false,
    needsSignIn: false,
    requireAccount: vi.fn(),
  }),
}));

vi.mock('@/components/shared/TiptapBlockEditor', () => ({
  TiptapBlockNotesEditor: () => <textarea aria-label="Scratch note" readOnly />,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem: vi.fn(), enterBrowse: vi.fn() }),
  useWorkspaceAppearance: () => ({ theme: 'dark', themePreset: 'default' }),
  useOptionalWorkspaceNavigation: () => null,
}));

vi.mock('../ScratchCommentsPanel', () => ({ ScratchCommentsPanel: () => null }));

// Import Code is its own chunk; here that chunk fails to load.
vi.mock('../import/ImportCodeModal', () => {
  throw new Error('Import Code chunk unavailable');
});

describe('ScratchWorkspace when Import Code cannot load', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('tells the learner and closes the dialog instead of breaking the workspace', async () => {
    render(
      <ScratchWorkspace
        variant="page"
        accountSyncReady
        onOpenProblem={vi.fn()}
        onOpenRoom={vi.fn()}
        onBrowse={vi.fn()}
      />,
    );
    fireEvent.keyDown(window, { key: 'i', metaKey: true });

    expect(await screen.findByText(/Couldn't open Import Code/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Import Code to Scratch' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Scratch navigator' })).toBeTruthy();
    expect(screen.getByTestId('scratch-workspace')).toBeTruthy();
  });
});
