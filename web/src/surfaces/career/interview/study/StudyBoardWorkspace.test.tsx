/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { StudyBoardWorkspace } from './StudyBoardWorkspace';

const state = vi.hoisted(() => ({ board: {} as Record<string, unknown> }));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { name: 'Amina' },
    session: { boardTitle: 'Graph study group' },
  }),
}));
vi.mock('./useStudyBoardDocument', () => ({ useStudyBoardDocument: () => state.board }));
vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', () => ({
  isYjsTransportEnabled: () => true,
}));
vi.mock('../console/AdmissionRoster', () => ({ AdmissionRoster: () => null }));
vi.mock('./StudyBoardOverview', () => ({ StudyBoardOverview: () => <div>Plan panel</div> }));
vi.mock('./StudyProblemShelf', () => ({ StudyProblemShelf: () => <div>Problem panel</div> }));
vi.mock('./StudyMemoryDeck', () => ({ StudyMemoryDeck: () => <div>Memory panel</div> }));
vi.mock('./StudyDiscussion', () => ({ StudyDiscussion: () => <div>Discussion panel</div> }));

beforeEach(() => {
  state.board = {
    ready: true,
    brief: 'Practice graphs',
    agenda: [],
    problems: [],
    cards: [],
    posts: [],
    persistenceError: null,
    canEdit: true,
    canDiscuss: true,
  };
});

describe('study board workspace', () => {
  it('says there is no room rather than connecting forever when the canvas has none', () => {
    state.board = { ...state.board, ready: false, mode: 'off', status: 'idle' };
    render(<StudyBoardWorkspace />);
    expect(screen.getByText('No live room yet')).toBeDefined();
    expect(screen.queryByText('Connecting to the shared board')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry connection' })).toBeNull();
  });

  it('switches between the four independent study surfaces', () => {
    render(<StudyBoardWorkspace />);
    const shown = (text: string) =>
      !screen.getByText(text).closest<HTMLElement>('[role="tabpanel"]')!.hidden;
    expect(shown('Plan panel')).toBe(true);
    expect(shown('Problem panel')).toBe(false);
    fireEvent.click(screen.getByRole('tab', { name: /Problems/ }));
    expect(shown('Problem panel')).toBe(true);
    expect(shown('Plan panel')).toBe(false);
    fireEvent.click(screen.getByRole('tab', { name: /Memory/ }));
    expect(shown('Memory panel')).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: /Discuss/ }));
    expect(shown('Discussion panel')).toBe(true);
    expect(screen.getByRole('tab', { name: /Discuss/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('keeps every surface mounted so a draft survives a tab switch', () => {
    render(<StudyBoardWorkspace />);
    // Mounted but hidden: the mocked panels render regardless of the tab.
    expect(screen.getByText('Discussion panel')).toBeDefined();
    fireEvent.click(screen.getByRole('tab', { name: /Discuss/ }));
    fireEvent.click(screen.getByRole('tab', { name: /Plan/ }));
    expect(screen.getByText('Discussion panel')).toBeDefined();
  });

  it('downloads a complete Markdown snapshot with a safe filename', async () => {
    let download = '';
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      download = this.download;
    });
    const create = vi.fn((_blob: Blob) => 'blob:study');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    render(<StudyBoardWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Export notes' }));
    expect(download).toBe('graph-study-group.md');
    expect(create).toHaveBeenCalledOnce();
    const blob = create.mock.calls[0]?.[0] as Blob;
    expect(await blob.text()).toContain('Practice graphs');
    click.mockRestore();
  });

  it('keeps export unavailable until the saved board has synced', () => {
    state.board = { ...state.board, ready: false, mode: 'transport', status: 'connecting' };
    render(<StudyBoardWorkspace />);
    expect(screen.getByRole('button', { name: 'Export notes' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByText('Connecting to the room')).toBeDefined();
  });

  it('surfaces a persistence failure without hiding live board content', () => {
    state.board = { ...state.board, persistenceError: 'Storage unavailable' };
    render(<StudyBoardWorkspace />);
    expect(screen.getByRole('alert').textContent).toContain('Storage unavailable');
    expect(screen.getByText('Plan panel')).toBeDefined();
  });
});
