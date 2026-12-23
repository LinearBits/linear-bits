/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { StudyBoardChrome } from './StudyBoardChrome';

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn() }),
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    session: { boardTitle: 'Graph study group' },
    players: [],
    spectators: [],
    isCollaborating: true,
    self: { id: 'host' },
    isHost: false,
  }),
}));
const yjs = vi.hoisted(() => ({
  synced: true,
  status: 'connected' as 'idle' | 'connecting' | 'connected',
  mode: 'transport' as 'off' | 'transport',
  persistenceError: null as string | null,
}));
vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => yjs,
}));
vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/yjs/yjsConfig')>();
  return { ...actual, isYjsTransportEnabled: () => true };
});
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('./StudyBoardWorkspace', () => ({
  StudyBoardWorkspace: ({
    open,
    pinned,
    onToggle,
    onPinToggle,
  }: {
    open: boolean;
    pinned: boolean;
    onToggle: () => void;
    onPinToggle: () => void;
  }) => (
    <aside
      id="study-workspace-panel"
      aria-label="Shared study workspace"
      data-open={open}
      data-pinned={pinned}
    >
      <button tabIndex={0} type="button" onClick={onToggle}>
        Collapse Shared Desk
      </button>
      <button tabIndex={0} type="button" onClick={onPinToggle}>
        Pin Shared Desk
      </button>
      <input aria-label="Draft in study tools" />
    </aside>
  ),
}));

describe('study board panes', () => {
  beforeEach(() => {
    window.localStorage.removeItem('linearbits:shared-desk:pinned');
    yjs.synced = true;
    yjs.status = 'connected';
    yjs.mode = 'transport';
  });

  it('switches desktop focus and mobile panes without losing the board or study draft', () => {
    const { container } = render(
      <StudyBoardChrome>
        <div role="group" aria-label="Study board">
          Board content
        </div>
      </StudyBoardChrome>,
    );
    const shell = container.querySelector('.study-board-shell')!;
    expect(screen.queryByRole('button', { name: 'Add panel or problem' })).toBeNull();
    const draft = screen.getByRole('textbox', { name: 'Draft in study tools' });
    fireEvent.change(draft, { target: { value: 'Remember BFS' } });

    const desktop = screen.getByRole('button', { name: 'Focus board' });
    expect(desktop.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(desktop);
    expect(shell.getAttribute('data-workspace-open')).toBe('false');
    expect(
      screen.getByRole('button', { name: 'Show study tools' }).getAttribute('aria-expanded'),
    ).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Show study tools' }));
    expect(shell.getAttribute('data-workspace-open')).toBe('true');

    expect(shell.getAttribute('data-mobile-pane')).toBe('board');
    fireEvent.click(screen.getByRole('button', { name: 'Open study tools' }));
    expect(shell.getAttribute('data-mobile-pane')).toBe('workspace');
    expect(
      screen.getByRole('button', { name: 'Back to board' }).getAttribute('aria-expanded'),
    ).toBe('true');
    expect((draft as HTMLInputElement).value).toBe('Remember BFS');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Shared Desk' }));
    expect(shell.getAttribute('data-mobile-pane')).toBe('board');
    expect(screen.getByRole('group', { name: 'Study board' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Open study tools' }));
    expect(shell.getAttribute('data-mobile-pane')).toBe('workspace');
    fireEvent.click(screen.getByRole('button', { name: 'Back to board' }));
    expect(shell.getAttribute('data-mobile-pane')).toBe('board');
  });

  it('keeps a collapsed right rail and pins the desk across Board and Tools views', () => {
    const { container, rerender } = render(
      <StudyBoardChrome boardView="ideas">
        <div role="group">Board</div>
      </StudyBoardChrome>,
    );
    const shell = container.querySelector('.study-board-shell')!;
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Shared Desk' }));
    expect(shell.getAttribute('data-workspace-open')).toBe('false');
    expect(
      screen
        .getByRole('complementary', { name: 'Shared study workspace' })
        .getAttribute('data-open'),
    ).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Pin Shared Desk' }));
    expect(shell.getAttribute('data-workspace-open')).toBe('true');
    expect(shell.getAttribute('data-workspace-pinned')).toBe('true');
    rerender(
      <StudyBoardChrome boardView="tools">
        <div role="group">Tools</div>
      </StudyBoardChrome>,
    );
    expect(shell.getAttribute('data-workspace-pinned')).toBe('true');
    expect(screen.getByRole('textbox', { name: 'Draft in study tools' })).toBeTruthy();
  });

  it('does not say the room is connecting when there is no room', () => {
    yjs.mode = 'off';
    yjs.synced = false;
    yjs.status = 'idle';
    render(
      <StudyBoardChrome>
        <div role="group">Board</div>
      </StudyBoardChrome>,
    );
    expect(screen.getByText('On this device')).toBeTruthy();
    expect(screen.queryByText('Connecting')).toBeNull();
  });

  it('shows room actions on demand and returns focus on Escape', () => {
    render(<StudyBoardChrome>Board</StudyBoardChrome>);
    const trigger = screen.getByRole('button', { name: /^Room controls/ });
    expect(screen.queryByRole('button', { name: 'Leave board' })).toBeNull();
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Room controls' })).toBeTruthy();
    const leave = screen.getByRole('button', { name: 'Leave board' });
    leave.focus();
    fireEvent.keyDown(leave, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });
});
