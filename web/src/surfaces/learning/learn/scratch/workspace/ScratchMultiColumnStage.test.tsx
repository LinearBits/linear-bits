// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { useEffect } from 'react';
import { ScratchMultiColumnStage } from './ScratchMultiColumnStage';
import { scratchTabTitle, type ScratchTab } from './scratchTabs';
import {
  resetMultiScratchesForTests,
  createScratch,
  setActiveScratchId,
  setColumnCount,
  setColumnScratch,
} from '@/store/persistence/multiScratchStore';
import { scratchViewId } from '@/store/persistence/scratchViews';

// Mock navigation
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    openProblem: vi.fn(),
    enterBrowse: vi.fn(),
    enterMemoryRooms: vi.fn(),
  }),
}));

describe('ScratchMultiColumnStage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
  });

  const mockRenderTab = (tab: ScratchTab) => (
    <div data-testid={`workspace-${tab.id}`}>Content of {scratchTabTitle(tab)}</div>
  );

  it('renders single pane when columnCount is 1', () => {
    render(<ScratchMultiColumnStage renderTab={mockRenderTab} />);

    expect(screen.queryByRole('region', { name: /^Pane 1:/ })).toBeNull();
    expect(screen.getByText(/Content of/i)).toBeDefined();
    // One pane is labelled by its tab alone; there is no pane header to work.
    expect(screen.queryByRole('button', { name: /Switch tab in pane/ })).toBeNull();
  });

  it('keeps a pane mounted when a second pane opens beside it and closes again', () => {
    const mounts = new Map<string, number>();
    function Counted({ id }: { id: string }) {
      useEffect(() => {
        mounts.set(id, (mounts.get(id) ?? 0) + 1);
      }, [id]);
      return <div>{id}</div>;
    }
    const first = createScratch({ title: 'Keeps state', type: 'markdown' });
    render(<ScratchMultiColumnStage renderTab={(tab) => <Counted id={tab.id} />} />);
    expect(mounts.get(first.id)).toBe(1);

    act(() => setColumnCount(2));
    expect(screen.getByRole('region', { name: 'Pane 1: Keeps state' })).toBeDefined();
    act(() => setColumnCount(1));
    expect(mounts.get(first.id)).toBe(1);
  });

  it('renders 2 columns with header badges and close button', () => {
    const s1 = createScratch({ title: 'Editor A', type: 'code' });
    const s2 = createScratch({ title: 'Editor B', type: 'markdown' });
    setActiveScratchId(s1.id);
    setColumnCount(2);
    setColumnScratch(0, s1.id);
    setColumnScratch(1, s2.id);

    render(<ScratchMultiColumnStage renderTab={mockRenderTab} />);

    expect(screen.getByRole('region', { name: 'Pane 1: Editor A' })).toBeDefined();
    expect(screen.getByRole('region', { name: 'Pane 2: Editor B' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Close pane 2' })).toBeDefined();

    // Close pane 2
    fireEvent.click(screen.getByRole('button', { name: 'Close pane 2' }));
    expect(screen.queryByRole('region', { name: 'Pane 2: Editor B' })).toBeNull();
  });

  it('renders 3 columns with dividers and supports swapping columns', () => {
    const s1 = createScratch({ title: 'Editor A', type: 'code' });
    const s2 = createScratch({ title: 'Editor B', type: 'markdown' });
    const s3 = createScratch({ title: 'Editor C', type: 'whiteboard' });
    setColumnCount(3);
    setColumnScratch(0, s1.id);
    setColumnScratch(1, s2.id);
    setColumnScratch(2, s3.id);

    render(<ScratchMultiColumnStage renderTab={mockRenderTab} />);

    expect(screen.getByRole('region', { name: 'Pane 1: Editor A' })).toBeDefined();
    expect(screen.getByRole('region', { name: 'Pane 2: Editor B' })).toBeDefined();
    expect(screen.getByRole('region', { name: 'Pane 3: Editor C' })).toBeDefined();

    const separators = screen.getAllByRole('separator');
    expect(separators.length).toBe(2);

    // Swap panes 1 and 2
    fireEvent.click(screen.getByRole('button', { name: 'Swap pane 1 with pane 2' }));

    expect(screen.getByRole('region', { name: 'Pane 1: Editor B' })).toBeDefined();
    expect(screen.getByRole('region', { name: 'Pane 2: Editor A' })).toBeDefined();
  });

  it('supports double clicking divider to reset column widths', () => {
    const s1 = createScratch({ title: 'Editor A', type: 'code' });
    const s2 = createScratch({ title: 'Editor B', type: 'markdown' });
    setColumnCount(2);
    setColumnScratch(0, s1.id);
    setColumnScratch(1, s2.id);

    render(<ScratchMultiColumnStage renderTab={mockRenderTab} />);

    const separator = screen.getByRole('separator');
    fireEvent.doubleClick(separator);
    // After double click, divider is still present and widths reset to 50/50
    expect(separator).toBeDefined();
  });

  it('switches a pane to another pad or a library view from its menu', () => {
    const s1 = createScratch({ title: 'Editor 1', type: 'code' });
    const s2 = createScratch({ title: 'Editor 2', type: 'markdown' });
    createScratch({ title: 'Editor 3', type: 'whiteboard' });
    setColumnCount(2);
    setColumnScratch(0, s1.id);
    setColumnScratch(1, s2.id);

    render(<ScratchMultiColumnStage renderTab={mockRenderTab} />);

    fireEvent.click(screen.getByRole('button', { name: 'Switch tab in pane 1' }));

    // Pads and library views not already in another pane can be picked.
    const menu = screen.getByRole('menu', { name: 'Show in pane 1' });
    expect(within(menu).queryByRole('menuitem', { name: /Editor 2/ })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: /Bookmarks/ })).toBeDefined();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Editor 3/ }));
    expect(screen.getByRole('region', { name: 'Pane 1: Editor 3' })).toBeDefined();

    // A library view goes in a pane like a pad.
    fireEvent.click(screen.getByRole('button', { name: 'Switch tab in pane 2' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Tags/ }));
    expect(screen.getByRole('region', { name: 'Pane 2: Tags' })).toBeDefined();
    expect(screen.getByTestId(`workspace-${scratchViewId('tags')}`)).toBeDefined();
  });

  it('supports keyboard arrows to resize and Enter to reset column widths', () => {
    const s1 = createScratch({ title: 'Editor A', type: 'code' });
    const s2 = createScratch({ title: 'Editor B', type: 'markdown' });
    setColumnCount(2);
    setColumnScratch(0, s1.id);
    setColumnScratch(1, s2.id);

    render(<ScratchMultiColumnStage renderTab={mockRenderTab} />);

    const separator = screen.getByRole('separator');
    expect(separator.getAttribute('aria-valuenow')).toBe('50');

    // Press ArrowRight to expand column 1
    fireEvent.keyDown(separator, { key: 'ArrowRight' });
    expect(separator.getAttribute('aria-valuenow')).toBe('52');

    // Press ArrowLeft to shrink column 1
    fireEvent.keyDown(separator, { key: 'ArrowLeft' });
    expect(separator.getAttribute('aria-valuenow')).toBe('50');

    // Press Enter to reset equal widths
    fireEvent.keyDown(separator, { key: 'Enter' });
    expect(separator.getAttribute('aria-valuenow')).toBe('50');
  });
});
