/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { INTERVIEW_NODE } from './IdeaInterviewCardBody';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const state = vi.hoisted(() => ({
  collab: null as null | { isCollaborating: boolean; isHost: boolean; session: { kind: string } },
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => state.collab,
}));
vi.mock('./ideaInterviewPanelBodies', () => ({
  IDEA_INTERVIEW_BODIES: {
    'prep-launch': () => <p>Launch body</p>,
    'interview-room': () => <p>Room controls</p>,
    'interview-scorecard': () => <p>Scorecard body</p>,
  },
}));

function makeProps(panel: string, far = false): IdeaNodeBodyProps {
  const note = { id: 'n1', kind: 'interview', title: '', meta: { panel } } as unknown as IdeaNote;
  return {
    note,
    board: {} as IdeaBoardApi,
    env: { openTool: vi.fn() } as unknown as IdeaNodeEnv,
    editing: false,
    setEditing: vi.fn(),
    selected: false,
    far,
  };
}

const Body = INTERVIEW_NODE.Body;

describe('interview node', () => {
  beforeEach(() => {
    state.collab = null;
  });

  it('renders its tool panel inside a no-drag body', async () => {
    const { container } = render(<Body {...makeProps('scorecard')} />);
    expect(await screen.findByText('Scorecard body')).toBeTruthy();
    expect(container.querySelector('.idea-interview')?.classList.contains('nodrag')).toBe(true);
  });

  it('turns Launch into room controls once the interview is live', async () => {
    state.collab = { isCollaborating: true, isHost: true, session: { kind: 'interview' } };
    render(<Body {...makeProps('launch')} />);
    expect(await screen.findByText('Room controls')).toBeTruthy();
  });

  it('keeps the tool private from a candidate', () => {
    state.collab = { isCollaborating: true, isHost: false, session: { kind: 'interview' } };
    render(<Body {...makeProps('scorecard')} />);
    expect(screen.getByText('Interviewer only')).toBeTruthy();
    expect(screen.queryByText('Scorecard body')).toBeNull();
  });

  it('shows just the tool name when zoomed far out', () => {
    render(<Body {...makeProps('scorecard', true)} />);
    expect(screen.getByText('Scorecard')).toBeTruthy();
  });

  it('mounts the tool once first seen up close, then keeps it through zooms and pans', async () => {
    const props = makeProps('scorecard', true);
    const view = render(<Body {...props} />);
    expect(screen.getByText('Scorecard')).toBeTruthy();
    view.rerender(<Body {...props} far={false} onStage={false} />);
    await Promise.resolve();
    expect(screen.queryByText('Scorecard body')).toBeNull();
    view.rerender(<Body {...props} far={false} onStage />);
    expect(await screen.findByText('Scorecard body')).toBeTruthy();
    view.rerender(<Body {...props} far onStage={false} />);
    expect(screen.getByText('Scorecard body')).toBeTruthy();
  });

  it('summarises with the tool and offers the matching Session Tool', () => {
    expect(INTERVIEW_NODE.summary?.(makeProps('recap').note)).toMatch(/^Recap — /);
    const props = makeProps('brief');
    const timer = INTERVIEW_NODE.actions?.(props).find(
      (item) => item.id === 'interview-timer-tool',
    );
    timer?.run();
    expect(props.env.openTool).toHaveBeenCalledWith('timer');
  });

  it('lets only an editing interviewer reveal a tool to the candidate', () => {
    const board = {
      canEdit: true,
      checkpoint: vi.fn(),
      setNoteMeta: vi.fn(),
      updateNote: vi.fn(),
    } as unknown as IdeaBoardApi;
    const host = {
      ...makeProps('scorecard'),
      board,
      env: { notify: vi.fn(), role: () => 'host' } as unknown as IdeaNodeEnv,
    };
    const reveal = INTERVIEW_NODE.actions!(host).find(
      (item) => item.id === 'toggle-reveal-candidate',
    )!;
    expect(reveal.disabled).toBe(false);
    reveal.run();
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.setNoteMeta).toHaveBeenCalledWith('n1', { revealedToCandidate: true });

    const guest = {
      ...host,
      env: { notify: vi.fn(), role: () => 'guest' } as unknown as IdeaNodeEnv,
    };
    const guestReveal = INTERVIEW_NODE.actions!(guest).find(
      (item) => item.id === 'toggle-reveal-candidate',
    )!;
    expect(guestReveal.disabled).toBe(true);
    const readOnly = { ...host, board: { ...board, canEdit: false } as IdeaBoardApi };
    const readOnlyReveal = INTERVIEW_NODE.actions!(readOnly).find(
      (item) => item.id === 'toggle-reveal-candidate',
    )!;
    expect(readOnlyReveal.disabled).toBe(true);
    vi.mocked(board.setNoteMeta).mockClear();
    guestReveal.run();
    readOnlyReveal.run();
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('settings switch the tool (renaming a default-named card) and the reveal, host only', () => {
    const board = {
      canEdit: true,
      checkpoint: vi.fn(),
      setNoteMeta: vi.fn(),
      updateNote: vi.fn(),
    } as unknown as IdeaBoardApi;
    const base = makeProps('scorecard');
    const props = {
      ...base,
      note: { ...base.note, title: 'Scorecard' },
      board,
      env: { notify: vi.fn(), role: () => 'host' } as unknown as IdeaNodeEnv,
    };
    const Settings = INTERVIEW_NODE.Settings!;
    const view = render(<Settings {...props} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Tool' }), {
      target: { value: 'recap' },
    });
    expect(board.setNoteMeta).toHaveBeenCalledWith('n1', { panel: 'recap' });
    expect(board.updateNote).toHaveBeenCalledWith('n1', { title: 'Recap' });
    fireEvent.click(screen.getByRole('switch', { name: 'Shown to the candidate' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith('n1', { revealedToCandidate: true });
    view.unmount();

    render(
      <Settings
        {...props}
        env={{ notify: vi.fn(), role: () => 'guest' } as unknown as IdeaNodeEnv}
      />,
    );
    expect((screen.getByRole('combobox', { name: 'Tool' }) as HTMLSelectElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('switch', { name: 'Shown to the candidate' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
