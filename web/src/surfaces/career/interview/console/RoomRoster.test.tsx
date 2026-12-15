/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomRoster } from './RoomRoster';

const mocks = vi.hoisted(() => ({
  players: [
    { id: 'u1', name: 'Alice', role: 'host' },
    { id: 'u2', name: 'Bob', role: 'guest' },
  ],
  self: { id: 'u1', name: 'Alice', role: 'host' },
  status: 'open',
  isCollaborating: true,
  spectators: [] as { id: string; name: string; role: string }[],
  isHost: true,
  hostFollow: false,
  followId: null as string | null,
  setFollowId: vi.fn(),
  recording: false,
  toast: vi.fn(),
}));

vi.mock('@/lib/hooks/toastBridge', () => ({ pushAppToast: mocks.toast }));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    players: mocks.players,
    self: mocks.self,
    status: mocks.status,
    isCollaborating: mocks.isCollaborating,
    spectators: mocks.spectators,
    isHost: mocks.isHost,
    room: 'ROOMREC',
    session: {
      kind: 'interview',
      interviewRuntime: { hostFollow: mocks.hostFollow, recording: mocks.recording },
    },
  }),
}));

vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasPresenceOptional: () => ({
    followId: mocks.followId,
    setFollowId: mocks.setFollowId,
    peers: [],
    pings: [],
    broadcastPing: vi.fn(),
  }),
}));

describe('RoomRoster', () => {
  beforeEach(() => {
    mocks.followId = null;
    mocks.status = 'open';
    mocks.isHost = true;
    mocks.hostFollow = false;
    mocks.self = { id: 'u1', name: 'Alice', role: 'host' };
    mocks.setFollowId.mockReset();
    mocks.recording = false;
    mocks.toast.mockReset();
  });

  it('shows guests a REC badge and tells them once while the host records', () => {
    mocks.isHost = false;
    mocks.self = { id: 'u2', name: 'Bob', role: 'guest' };
    mocks.recording = true;
    const view = render(<RoomRoster />);
    expect(view.getByTestId('studio-guest-rec')).toBeTruthy();
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    view.rerender(<RoomRoster />);
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    view.unmount();

    mocks.isHost = true;
    mocks.self = { id: 'u1', name: 'Alice', role: 'host' };
    expect(render(<RoomRoster />).queryByTestId('studio-guest-rec')).toBeNull();
  });

  it('renders participant avatars with initials and status', () => {
    const { getByTestId, getByText } = render(<RoomRoster showStatus />);
    expect(getByTestId('studio-room-roster')).toBeTruthy();
    expect(getByText('Live')).toBeTruthy();
    // Alice -> AL, Bob -> BO
    expect(getByText('AL')).toBeTruthy();
    expect(getByText('BO')).toBeTruthy();
  });

  it('allows clicking a peer avatar to start following them', () => {
    const { getByLabelText } = render(<RoomRoster />);
    const bobBtn = getByLabelText("Follow Bob's view");
    fireEvent.click(bobBtn);
    expect(mocks.setFollowId).toHaveBeenCalledWith('u2');
  });

  it('indicates active follow state and allows clicking to stop', () => {
    mocks.followId = 'u2';
    const { getByLabelText } = render(<RoomRoster />);
    const stopBtn = getByLabelText('Stop following Bob');
    expect(stopBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(stopBtn);
    expect(mocks.setFollowId).toHaveBeenCalledWith(null);
  });

  it('says reconnecting while the relay wins the seat back', () => {
    mocks.status = 'connecting';
    const { getByText } = render(<RoomRoster showStatus />);
    expect(getByText('Reconnecting')).toBeTruthy();
  });

  it('keeps a guest on the host while the host leads', () => {
    mocks.isHost = false;
    mocks.hostFollow = true;
    mocks.self = { id: 'u2', name: 'Bob', role: 'guest' };
    mocks.followId = 'u1';
    const { getByLabelText } = render(<RoomRoster />);
    fireEvent.click(getByLabelText('Alice is leading — you’re following their view'));
    expect(mocks.setFollowId).not.toHaveBeenCalled();
  });

  it('lets a guest follow anyone once the host has dropped, despite a stale "follow me"', () => {
    const seated = mocks.players;
    mocks.players = [
      { id: 'u2', name: 'Bob', role: 'guest' },
      { id: 'u3', name: 'Cara', role: 'guest' },
    ];
    mocks.isHost = false;
    mocks.hostFollow = true;
    mocks.self = { id: 'u2', name: 'Bob', role: 'guest' };
    try {
      const { getByLabelText } = render(<RoomRoster />);
      fireEvent.click(getByLabelText("Follow Cara's view"));
      expect(mocks.setFollowId).toHaveBeenCalledWith('u3');
    } finally {
      mocks.players = seated;
    }
  });

  it('shows every joined person in a ten-person room and updates as the roster changes', () => {
    const seated = mocks.players;
    mocks.players = Array.from({ length: 10 }, (_, index) => ({
      id: `u${index + 1}`,
      name: `Teammate ${index + 1}`,
      role: index === 0 ? 'host' : 'guest',
    }));
    mocks.self = mocks.players[0]!;
    try {
      const { getByRole, getByLabelText, rerender } = render(<RoomRoster />);
      fireEvent.click(getByLabelText('Show all 10 people in the room'));
      expect(
        getByRole('dialog', { name: 'People in this room' }).querySelectorAll('li'),
      ).toHaveLength(10);
      mocks.players = mocks.players.slice(0, 9);
      rerender(<RoomRoster />);
      expect(getByLabelText('Show all 9 people in the room')).toBeTruthy();
      expect(
        getByRole('dialog', { name: 'People in this room' }).querySelectorAll('li'),
      ).toHaveLength(9);
    } finally {
      mocks.players = seated;
      mocks.self = seated[0]!;
    }
  });
});
