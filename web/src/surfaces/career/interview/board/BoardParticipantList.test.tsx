/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/state/collabTypes';
import { BoardParticipantList, roomParticipants } from './BoardParticipantList';

function room(players: CanvasCollabApi['players'], spectators: CanvasCollabApi['spectators'] = []) {
  return { isCollaborating: true, self: players[0] ?? null, players, spectators };
}

describe('board participants', () => {
  it('lists ten unique people including watch-only seats', () => {
    const players = Array.from({ length: 9 }, (_, index) => ({
      id: `p${index}`,
      name: `Person ${index}`,
      role: index === 0 ? ('host' as const) : ('guest' as const),
    }));
    const collab = room(players, [{ id: 'viewer', name: 'Viewer', role: 'spectator' }]);
    expect(roomParticipants(collab)).toHaveLength(10);
    render(<BoardParticipantList collab={collab} />);
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('Viewer')).toBeTruthy();
    expect(screen.getByText('Viewing')).toBeTruthy();
    expect(
      screen.getByRole('region', { name: 'People in this room' }).querySelectorAll('li'),
    ).toHaveLength(10);
  });

  it('labels a comment-only guest as commenting', () => {
    const collab = {
      ...room([
        { id: 'host', name: 'Host', role: 'host' },
        { id: 'guest', name: 'Guest', role: 'guest' },
      ]),
      session: {
        kind: 'collab' as const,
        interviewRuntime: {
          timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
          locked: false,
          hostFollow: false,
          hostFrameFollow: false,
          boardShare: {
            guestAccess: 'comment' as const,
            presence: true,
            hideInterviewCards: true,
            hiddenTools: [],
          },
        },
      },
    };
    render(<BoardParticipantList collab={collab} />);
    expect(screen.getByText('Commenting')).toBeTruthy();
    expect(screen.queryByText('Editing')).toBeNull();
  });

  it('shows room membership only while the relay holds a live room', () => {
    const collab = room([{ id: 'host', name: 'Host', role: 'host' }]);
    expect(roomParticipants({ ...collab, isCollaborating: false })).toHaveLength(0);
    expect(roomParticipants({ ...collab, players: [collab.players[0]!] })).toHaveLength(1);
  });
});
