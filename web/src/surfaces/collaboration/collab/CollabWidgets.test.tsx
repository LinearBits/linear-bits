// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COLLAB_INTERVIEW_SETTINGS_WIDGET } from './CollabInterviewSettingsWidget';
import { COLLAB_COMMENTS_WIDGET } from './CollabCommentsWidget';
import { COLLAB_CHAT_WIDGET } from './CollabChatWidget';
import { COLLAB_SESSION_WIDGET } from './CollabSessionWidget';

const room = vi.hoisted(() => ({
  session: {
    kind: 'interview',
    interview: { hideHints: false, hideSolutions: true },
    interviewRuntime: { locked: false },
  },
  isHost: true,
  isCollaborating: true,
  role: 'host',
  room: null as string | null,
  status: 'closed',
  players: [],
  spectators: [],
  self: { id: 'host', name: 'Lee', role: 'host' },
  updateInterviewSettings: vi.fn(),
  removeComment: vi.fn(),
  resolveComment: vi.fn(),
  joinSession: vi.fn(),
  comments: [
    {
      id: '1',
      authorId: 'host',
      authorName: 'Lee',
      x: 1,
      y: 2,
      text: 'Check the join',
      resolved: false,
      replies: [],
    },
    {
      id: '2',
      authorId: 'guest',
      authorName: 'Jo',
      x: 3,
      y: 4,
      text: 'Earlier note',
      resolved: true,
      replies: [{}],
    },
  ],
}));
const comms = vi.hoisted(() => ({
  sendChat: vi.fn(),
  sendReaction: vi.fn(),
  messages: [{ id: '1', fromId: 'guest', name: 'Jo', text: 'Ready?' }],
}));
const center = vi.hoisted(() => vi.fn());
vi.mock('./CanvasCollabProvider', () => ({
  useCanvasCollab: () => room,
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/board', () => ({ useBoard: () => ({ setCenter: center }) }));
vi.mock('@/surfaces/collaboration/realtime', () => ({
  useRoomComms: () => comms,
  chatAuthorKey: () => 'host',
  normalizeRoomCode: (s: string) => s.trim().toUpperCase(),
}));
vi.mock('@/components/shared/nodeui', () => ({
  RADIUS_CTRL: '',
  RADIUS_SHELL: '',
  Chip: () => null,
}));
vi.mock('@/components/shared', () => ({ ConnectionDot: () => null }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceAppearance: () => ({}),
  useWorkspaceNavigation: () => ({}),
  useWorkspaceDir: () => 'TB',
}));
vi.mock('@/content/catalogStore', () => ({
  useCatalogItem: () => undefined,
  getLiveCatalog: vi.fn(),
}));
vi.mock('@/hooks/anonymousHost', () => ({ useIsAnonymousHost: () => false }));
vi.mock('@/store/navigation/shareState', () => ({ buildInviteUrl: vi.fn() }));
vi.mock('@/core/interviewLayout', () => ({}));
vi.mock('./useInterviewInviteUrl', () => ({ buildInterviewInvite: vi.fn() }));
vi.mock('./state/useSessionState', () => ({ MIN_ROOM_CODE_LENGTH: 4 }));

const Settings = COLLAB_INTERVIEW_SETTINGS_WIDGET.Body;
const Comments = COLLAB_COMMENTS_WIDGET.Body;
const Chat = COLLAB_CHAT_WIDGET.Body;
const Session = COLLAB_SESSION_WIDGET.Body;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  room.role = 'host';
  room.room = null;
  room.isHost = true;
  room.session.interviewRuntime.locked = false;
  comms.messages = comms.messages.slice(0, 1);
});

describe('Collaboration sidebar', () => {
  it('shows permissions only to hosts and updates only the chosen setting', () => {
    const view = render(<Settings />);
    expect(screen.getByRole('group', { name: 'Candidate view' })).toBeTruthy();
    const move = screen.getByRole('switch', { name: 'Guest can move nodes' });
    expect(move.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(move);
    expect(room.updateInterviewSettings).toHaveBeenCalledWith({ guestCanMoveNodes: true });
    room.isHost = false;
    view.rerender(<Settings />);
    expect(screen.queryByRole('switch')).toBeNull();
  });
  it('narrows comments and moves the viewport only on request', () => {
    render(<Comments />);
    expect(screen.getAllByRole('button', { name: 'Delete comment' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Resolved 1' }));
    expect(screen.queryByText('Check the join')).toBeNull();
    expect(screen.getByText('1 reply')).toBeTruthy();
    expect(center).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Earlier note/ }));
    expect(center).toHaveBeenCalledWith(3, 4, expect.objectContaining({ zoom: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(room.resolveComment).toHaveBeenCalledWith('2', false);
    expect(room.removeComment).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Resolved 1' }));
  });
  it('keeps guest and spectator threads readable when editing is unavailable', () => {
    room.role = 'guest';
    room.session.interviewRuntime.locked = true;
    const view = render(<Comments />);
    expect(screen.getByText('The host has locked comments.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reopen' })).toBeNull();
    room.role = 'spectator';
    room.session.interviewRuntime.locked = false;
    view.rerender(<Comments />);
    expect(screen.getByText('Spectators can read comments.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete comment' })).toBeNull();
  });
  it('keeps chat history in place until the user jumps to the latest message', async () => {
    const view = render(<Chat />);
    const log = screen.getByRole('region', { name: 'Chat history' });
    expect(log.tabIndex).toBe(0);
    await act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    Object.defineProperties(log, { clientHeight: { value: 110 }, scrollHeight: { value: 480 } });
    log.scrollTop = 50;
    fireEvent.scroll(log);
    comms.messages = [...comms.messages, { id: '2', fromId: 'guest', name: 'Jo', text: 'Hello' }];
    view.rerender(<Chat />);
    await act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    expect(log.scrollTop).toBe(50);
    fireEvent.click(screen.getByRole('button', { name: 'Jump to latest 1 new' }));
    await waitFor(() => expect(log.scrollTop).toBe(480));
    expect(document.activeElement).toBe(log);
    expect(comms.sendChat).not.toHaveBeenCalled();
  });
  it('keeps the draft on a reconnect and never carries it into another room', () => {
    room.room = 'FIRST';
    const view = render(<Chat />);
    const composer = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Message…' });
    fireEvent.change(composer(), { target: { value: 'Private review draft' } });
    view.rerender(<Chat />);
    expect(composer().value).toBe('Private review draft');
    room.room = 'SECOND';
    view.rerender(<Chat />);
    expect(composer().value).toBe('');
    expect(comms.sendChat).not.toHaveBeenCalled();
  });
  it('labels the join field and explains incomplete codes without joining', () => {
    render(<Session />);
    const input = screen.getByRole('textbox', { name: 'Join code' });
    fireEvent.change(input, { target: { value: 'ab' } });
    expect(screen.getByText('Enter at least 4 characters.')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'abcd' } });
    expect(screen.queryByText('Enter at least 4 characters.')).toBeNull();
    expect(room.joinSession).not.toHaveBeenCalled();
  });
});
