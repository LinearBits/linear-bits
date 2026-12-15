// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { ScratchPadContent } from '../ScratchPadContent';
import {
  resetMultiScratchesForTests,
  createScratch,
  setActiveScratchId,
  setSplitScratchId,
} from '@/store/persistence/multiScratchStore';

// Mock navigation
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    openProblem: vi.fn(),
    enterBrowse: vi.fn(),
    enterMemoryRooms: vi.fn(),
  }),
}));

// Mock personalization access
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    canMark: true,
    planUnresolved: false,
    needsSignIn: false,
    requireAccount: vi.fn(),
  }),
}));

describe('ScratchSplitView', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
  });

  it('renders single pane initially, then switches to dual split view when split scratch is set', () => {
    const s1 = createScratch({ title: 'Editor A', type: 'code', content: 'console.log("A")' });
    const s2 = createScratch({ title: 'Editor B', type: 'code', content: 'console.log("B")' });
    setActiveScratchId(s1.id);

    const { rerender } = render(<ScratchPadContent />);
    expect(screen.queryByRole('region', { name: /^Pane 1:/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Editor A/, current: true })).toBeDefined();

    // Enable Split View
    act(() => setSplitScratchId(s2.id));
    rerender(<ScratchPadContent />);

    expect(screen.getByRole('region', { name: 'Pane 1: Editor A' })).toBeDefined();
    expect(screen.getByRole('region', { name: 'Pane 2: Editor B' })).toBeDefined();

    // Close the second pane via its X button
    fireEvent.click(screen.getByRole('button', { name: 'Close pane 2' }));
    rerender(<ScratchPadContent />);

    expect(screen.queryByRole('region', { name: /^Pane 2:/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Editor A/, current: true })).toBeDefined();
  });
});
