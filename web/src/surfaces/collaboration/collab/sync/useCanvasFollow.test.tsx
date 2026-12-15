/** @vitest-environment happy-dom */
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CanvasFollowBridge } from './useCanvasFollow';

const mocks = vi.hoisted(() => ({
  collab: {
    players: [{ id: 'host', role: 'host' }] as { id: string; role: string }[],
    isHost: true,
    isCollaborating: true,
    session: { kind: 'collab', interviewRuntime: { hostFollow: false } },
    broadcastViewport: vi.fn(),
  },
  presence: { followId: null as string | null, setFollowId: vi.fn(), peers: [] as unknown[] },
  board: {
    setViewport: vi.fn(),
    getViewport: () => ({ x: 120, y: -40, zoom: 0.8 }),
  },
}));

vi.mock('../CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
  useCanvasPresence: () => mocks.presence,
}));
vi.mock('@/surfaces/collaboration/board', () => ({ useBoard: () => mocks.board }));

describe('CanvasFollowBridge', () => {
  beforeEach(() => {
    mocks.collab.broadcastViewport = vi.fn();
    mocks.collab.isHost = true;
    mocks.collab.isCollaborating = true;
    mocks.collab.players = [{ id: 'host', role: 'host' }];
    mocks.collab.session = { kind: 'collab', interviewRuntime: { hostFollow: false } };
  });

  it('sends where this screen is when someone joins, so a new follower moves at once', () => {
    const { rerender } = render(<CanvasFollowBridge />);
    expect(mocks.collab.broadcastViewport).toHaveBeenLastCalledWith({ x: 120, y: -40, zoom: 0.8 });
    const sent = mocks.collab.broadcastViewport.mock.calls.length;

    // A presence flush alone sends nothing (it would bounce between peers).
    mocks.presence = { ...mocks.presence, peers: [] };
    rerender(<CanvasFollowBridge />);
    expect(mocks.collab.broadcastViewport).toHaveBeenCalledTimes(sent);

    mocks.collab.players = [...mocks.collab.players, { id: 'guest', role: 'guest' }];
    rerender(<CanvasFollowBridge />);
    expect(mocks.collab.broadcastViewport).toHaveBeenCalledTimes(sent + 1);

    mocks.collab.session = { kind: 'collab', interviewRuntime: { hostFollow: true } };
    rerender(<CanvasFollowBridge />);
    expect(mocks.collab.broadcastViewport).toHaveBeenCalledTimes(sent + 2);
  });

  // A guest's relay blip resets presence, follow included, while the host's id
  // and "follow me" are unchanged — the pin has to come back with the relay.
  it('pins a guest to the host again after its relay reconnects', () => {
    mocks.collab.isHost = false;
    mocks.collab.isCollaborating = true;
    mocks.collab.session = { kind: 'collab', interviewRuntime: { hostFollow: true } };
    mocks.presence.setFollowId = vi.fn();
    const { rerender } = render(<CanvasFollowBridge />);
    expect(mocks.presence.setFollowId).toHaveBeenLastCalledWith('host');
    const pins = mocks.presence.setFollowId.mock.calls.length;

    mocks.collab.isCollaborating = false;
    rerender(<CanvasFollowBridge />);
    mocks.collab.isCollaborating = true;
    rerender(<CanvasFollowBridge />);
    expect(mocks.presence.setFollowId).toHaveBeenCalledTimes(pins + 1);
    expect(mocks.presence.setFollowId).toHaveBeenLastCalledWith('host');
  });
});
