// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasToolbar } from './CanvasToolbar';
import { AlignDropdown } from './CanvasTools';

const tools = vi.hoisted(() => ({
  selCount: 3,
  canUndo: false,
  canRedo: false,
  onAlign: vi.fn(),
  onDistribute: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({}),
  useWorkspaceCanvasAdd: () => null,
  useWorkspaceCanvasHud: () => ({ tools, setSnap: vi.fn(), setHandTool: vi.fn() }),
  useWorkspaceNavigation: () => ({ mode: 'visualize' }),
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => null,
}));
vi.mock('@/surfaces/collaboration/collab/commentPlacement', () => ({
  useCommentPlacing: () => false,
}));
vi.mock('@/surfaces/collaboration/collab/state/useCommentState', () => ({}));
vi.mock('@/shell/chrome/GlobalCodeLanguageSelect', () => ({
  GlobalCodeLanguageSelect: () => <select aria-label="Language" />,
}));
vi.mock('@/surfaces/collaboration/collab/CollabInlineCapsule', () => ({
  CollabInlineCapsule: () => null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function toolbar() {
  render(<CanvasToolbar lock={false} onToggleLock={vi.fn()} onTidy={vi.fn()} placement="header" />);
  return {
    bar: screen.getByRole('toolbar'),
    start: screen.getByRole('button', { name: /^Select/ }),
    align: screen.getByRole('button', { name: 'Align and distribute' }),
    end: screen.getByRole('button', { name: 'Open sidebar' }),
  };
}

describe('Canvas toolbar controls', () => {
  it('moves between tools at the scroll edges, skipping unavailable history actions', () => {
    const { start, align, end } = toolbar();
    start.focus();
    fireEvent.keyDown(start, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(end);
    fireEvent.keyDown(end, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(align);
    fireEvent.keyDown(align, { key: 'Home' });
    expect(document.activeElement).toBe(start);
    fireEvent.keyDown(start, { key: 'End' });
    expect(document.activeElement).toBe(end);
  });

  it('follows RTL order without intercepting native controls or modified shortcuts', () => {
    const { bar, start, end } = toolbar();
    bar.style.direction = 'rtl';
    const language = screen.getByRole('combobox');
    language.focus();
    expect(fireEvent.keyDown(language, { key: 'ArrowLeft' })).toBe(true);
    expect(document.activeElement).toBe(language);
    start.focus();
    expect(fireEvent.keyDown(start, { key: 'ArrowRight', altKey: true })).toBe(true);
    expect(document.activeElement).toBe(start);
    fireEvent.keyDown(start, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(end);
  });

  it('keeps focus inside the alignment dialog and restores the trigger after choosing an action', async () => {
    const { align } = toolbar();
    align.focus();
    fireEvent.click(align);
    const panel = await screen.findByRole('dialog', { name: 'Align and distribute' });
    expect(align.getAttribute('aria-controls')).toBe(panel.id);
    const left = within(panel).getByRole('button', { name: 'Align left' });
    await waitFor(() => expect(document.activeElement).toBe(left));
    fireEvent.keyDown(left, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(left);
    fireEvent.click(within(panel).getByRole('button', { name: 'Distribute vertically' }));
    expect(tools.onDistribute).toHaveBeenCalledWith('v');
    expect(tools.onAlign).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(align));
    expect(align.getAttribute('aria-expanded')).toBe('false');
  });

  it('hides distribution for pairs and closes a standalone control without applying changes', async () => {
    render(
      <AlignDropdown selCount={2} onAlign={tools.onAlign} onDistribute={tools.onDistribute} />,
    );
    const trigger = screen.getByRole('button', { name: 'Align and distribute' });
    fireEvent.click(trigger);
    const panel = await screen.findByRole('dialog');
    expect(within(panel).queryByRole('button', { name: /^Distribute/ })).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(tools.onAlign).not.toHaveBeenCalled();
    expect(tools.onDistribute).not.toHaveBeenCalled();
  });
});
