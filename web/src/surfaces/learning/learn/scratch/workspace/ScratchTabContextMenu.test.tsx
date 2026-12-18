// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach, onTestFinished } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ScratchTabContextMenu } from './ScratchTabContextMenu';
import { setVisitScratchNote, type ScratchItem } from '@/store/persistence/multiScratchStore';
import * as multiStore from '@/store/persistence/multiScratchStore';
import { blocksJsonFromMarkdown } from '@/store/persistence/scratchNoteBlocks';

const mockAccess = vi.hoisted(() => ({
  canMark: true,
  planUnresolved: false,
  requireAccount: vi.fn(),
}));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => mockAccess,
}));

describe('ScratchTabContextMenu', () => {
  const mockScratch: ScratchItem = {
    id: 'test-tab-1',
    title: 'Algorithm Scratch',
    type: 'code',
    codeLang: 'typescript',
    content: 'console.log("hello")',
    tags: ['algo'],
    pinned: false,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const defaultProps = {
    scratch: mockScratch,
    position: { x: 100, y: 150 },
    totalTabs: 4,
    isFirst: false,
    isLast: false,
    onClose: vi.fn(),
    onStartRename: vi.fn(),
    onShowToast: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockAccess.canMark = true;
    mockAccess.planUnresolved = false;
  });

  it('copies only the visit note and prompts before duplicating a locked saved note', () => {
    mockAccess.canMark = false;
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    setVisitScratchNote('test-tab-1', blocksJsonFromMarkdown('visit note'));
    render(
      <ScratchTabContextMenu
        {...defaultProps}
        scratch={{
          ...mockScratch,
          type: 'markdown',
          noteFormat: 'blocks',
          content: blocksJsonFromMarkdown('saved Pro note'),
        }}
      />,
    );

    fireEvent.click(screen.getByText('Copy content'));
    expect(writeText).toHaveBeenCalledWith('visit note');
    const duplicate = screen.getByRole('menuitem', { name: 'Duplicate (locked)' });
    expect(duplicate.querySelector('.lucide-copy')).toBeTruthy();
    expect(duplicate.querySelector('[data-pro-lock]')).toBeTruthy();
    fireEvent.click(duplicate);
    expect(mockAccess.requireAccount).toHaveBeenCalledOnce();
  });

  it('holds the Duplicate lock until the plan answers, and never shows it on code', () => {
    mockAccess.canMark = false;
    mockAccess.planUnresolved = true;
    const { unmount } = render(
      <ScratchTabContextMenu {...defaultProps} scratch={{ ...mockScratch, type: 'markdown' }} />,
    );
    expect(
      screen.getByRole('menuitem', { name: 'Duplicate' }).querySelector('[data-pro-lock]'),
    ).toBeNull();
    unmount();
    mockAccess.planUnresolved = false;
    render(<ScratchTabContextMenu {...defaultProps} />);
    expect(
      screen.getByRole('menuitem', { name: 'Duplicate' }).querySelector('[data-pro-lock]'),
    ).toBeNull();
  });

  it('does not offer closing or unpinning the account note tab', () => {
    render(
      <ScratchTabContextMenu
        {...defaultProps}
        scratch={{ ...mockScratch, id: 'default-scratch-note', type: 'markdown', pinned: true }}
      />,
    );
    expect(screen.getByRole('menuitem', { name: 'Delete scratch' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.queryByText('Unpin')).toBeNull();
  });

  it('asks before closing a tab containing saved note text', () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    const deleteSpy = vi.spyOn(multiStore, 'deleteScratch');
    render(
      <ScratchTabContextMenu
        {...defaultProps}
        scratch={{
          ...mockScratch,
          type: 'markdown',
          content: blocksJsonFromMarkdown('saved note'),
        }}
      />,
    );
    fireEvent.click(screen.getByText('Delete scratch'));
    expect(confirm).toHaveBeenCalledOnce();
    expect(deleteSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('renders menu items with scratch information', () => {
    render(<ScratchTabContextMenu {...defaultProps} />);

    expect(screen.getByText('Algorithm Scratch')).toBeDefined();
    expect(screen.getByText('code (typescript)')).toBeDefined();
    expect(screen.getByText('Rename')).toBeDefined();
    expect(screen.getByText('Pin')).toBeDefined();
    expect(screen.getByText('Duplicate')).toBeDefined();
    expect(screen.getByText('Move up')).toBeDefined();
    expect(screen.getByText('Move down')).toBeDefined();
    expect(screen.getByText('Copy content')).toBeDefined();
    expect(screen.getByText('Export scratch file')).toBeDefined();
    expect(screen.getByText('Delete scratch')).toBeDefined();
    expect(screen.getByText('Delete other scratches')).toBeDefined();
    // One pane open: pane 1, or a new pane beside it.
    expect(screen.getByText('Open in pane 1')).toBeDefined();
    expect(screen.getByText('Open in new pane 2')).toBeDefined();
    expect(screen.queryByText(/pane 3/)).toBeNull();
  });

  it('triggers onStartRename when Rename is clicked', () => {
    render(<ScratchTabContextMenu {...defaultProps} />);
    fireEvent.click(screen.getByText('Rename'));
    expect(defaultProps.onStartRename).toHaveBeenCalledWith('test-tab-1');
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('triggers pinScratch when Pin is clicked', () => {
    const pinSpy = vi.spyOn(multiStore, 'pinScratch');
    render(<ScratchTabContextMenu {...defaultProps} />);
    fireEvent.click(screen.getByText('Pin'));
    expect(pinSpy).toHaveBeenCalledWith('test-tab-1', true);
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('moves through the stored order, or the host’s own order when it passes one', () => {
    const moveSpy = vi.spyOn(multiStore, 'moveScratch');
    const { rerender } = render(<ScratchTabContextMenu {...defaultProps} />);
    fireEvent.click(screen.getByText('Move up'));
    expect(moveSpy).toHaveBeenCalledWith('test-tab-1', 'left');

    rerender(<ScratchTabContextMenu {...defaultProps} />);
    fireEvent.click(screen.getByText('Move down'));
    expect(moveSpy).toHaveBeenCalledWith('test-tab-1', 'right');

    moveSpy.mockClear();
    const onMove = vi.fn();
    rerender(<ScratchTabContextMenu {...defaultProps} onMove={onMove} />);
    fireEvent.click(screen.getByText('Move up'));
    expect(onMove).toHaveBeenCalledWith('up');
    expect(moveSpy).not.toHaveBeenCalled();
  });

  it('asks before Close tab deletes a written scratch, and keeps it on cancel', async () => {
    const deleteSpy = vi.spyOn(multiStore, 'deleteScratch').mockReturnValue(true);
    const originalConfirm = window.confirm;
    const confirmMock = vi.fn(() => false);
    window.confirm = confirmMock;
    try {
      render(<ScratchTabContextMenu {...defaultProps} />);
      fireEvent.click(screen.getByText('Delete scratch'));
      await waitFor(() =>
        expect(confirmMock).toHaveBeenCalledWith(
          'Delete “Algorithm Scratch”? This cannot be undone.',
        ),
      );
      expect(deleteSpy).not.toHaveBeenCalled();
      expect(defaultProps.onClose).toHaveBeenCalled();
    } finally {
      window.confirm = originalConfirm;
      deleteSpy.mockRestore();
    }
  });

  it('deletes one scratch or every other one', async () => {
    const originalConfirm = window.confirm;
    window.confirm = vi.fn(() => true);
    onTestFinished(() => {
      window.confirm = originalConfirm;
    });
    const deleteSpy = vi.spyOn(multiStore, 'deleteScratch');
    const closeOthersSpy = vi.spyOn(multiStore, 'closeOtherScratches');

    const { rerender } = render(<ScratchTabContextMenu {...defaultProps} />);
    fireEvent.click(screen.getByText('Delete scratch'));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('test-tab-1'));

    rerender(<ScratchTabContextMenu {...defaultProps} />);
    fireEvent.click(screen.getByText('Delete other scratches'));
    await waitFor(() => expect(closeOthersSpy).toHaveBeenCalledWith('test-tab-1'));
  });

  it('takes Escape for itself and asks the host to refocus the row', () => {
    const hostEscape = vi.fn();
    document.addEventListener('keydown', hostEscape);
    try {
      render(<ScratchTabContextMenu {...defaultProps} />);
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
      expect(defaultProps.onClose).toHaveBeenCalledWith(true);
      // A drawer listening on the document never sees it.
      expect(hostEscape).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', hostEscape);
    }
  });

  it('moves among its items with the arrow keys, inside the menu only', () => {
    render(<ScratchTabContextMenu {...defaultProps} />);
    const items = screen.getAllByRole('menuitem').filter((item) => !item.hasAttribute('disabled'));
    items[0]!.focus();
    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    // An arrow key outside the menu is left alone.
    const outside = document.createElement('textarea');
    document.body.append(outside);
    outside.focus();
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    outside.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    outside.remove();
  });

  it('lets its own button close it instead of reopening it', () => {
    const anchor = document.createElement('button');
    document.body.append(anchor);
    render(<ScratchTabContextMenu {...defaultProps} anchor={anchor} />);
    fireEvent.mouseDown(anchor);
    expect(defaultProps.onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(document.body);
    expect(defaultProps.onClose).toHaveBeenCalledWith(false);
    anchor.remove();
  });

  it('opens the scratch in an existing pane or one new pane, and reports where it landed', () => {
    multiStore.resetMultiScratchesForTests();
    const openSpy = vi.spyOn(multiStore, 'openInPane').mockImplementation((pane) => pane);
    const onOpenedInPane = vi.fn();
    const props = { ...defaultProps, onOpenedInPane };
    const { rerender } = render(<ScratchTabContextMenu {...props} />);

    fireEvent.click(screen.getByText('Open in pane 1'));
    expect(openSpy).toHaveBeenCalledWith(0, 'test-tab-1');

    rerender(<ScratchTabContextMenu {...props} />);
    fireEvent.click(screen.getByText('Open in new pane 2'));
    expect(openSpy).toHaveBeenCalledWith(1, 'test-tab-1');
    expect(onOpenedInPane).toHaveBeenLastCalledWith(1);

    // Two panes open: pane 3 is offered as the next new one, never skipped to.
    multiStore.setColumnCount(2);
    rerender(<ScratchTabContextMenu {...props} position={{ x: 101, y: 150 }} />);
    fireEvent.click(screen.getByText('Open in new pane 3'));
    expect(openSpy).toHaveBeenCalledWith(2, 'test-tab-1');
    expect(onOpenedInPane).toHaveBeenLastCalledWith(2);
    openSpy.mockRestore();
    multiStore.resetMultiScratchesForTests();
  });
});
