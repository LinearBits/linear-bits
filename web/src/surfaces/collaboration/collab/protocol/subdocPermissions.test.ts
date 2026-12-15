import { describe, expect, it } from 'vitest';
import { canEditSubDoc, canMoveCanvasNodes, resolveSubDocSenderRole } from './subdocPermissions';

describe('subdocPermissions', () => {
  it('allows solo editing', () => {
    expect(
      canEditSubDoc(
        { role: null, session: { kind: 'solo' }, isCollaborating: false },
        'whiteboard',
      ),
    ).toBe(true);
  });

  it('blocks spectators', () => {
    expect(
      canEditSubDoc(
        { role: 'spectator', session: { kind: 'collab' }, isCollaborating: true },
        'collab-code',
      ),
    ).toBe(false);
  });

  it('reads the retired board-edit-off flag as Comment: guests still edit the shared surfaces', () => {
    const session = {
      kind: 'interview' as const,
      interview: { hideHints: true, hideSolutions: true, guestCanEditBoard: false },
    };
    for (const kind of ['whiteboard', 'notes'] as const) {
      expect(canEditSubDoc({ role: 'guest', session, isCollaborating: true }, kind)).toBe(true);
      expect(
        canEditSubDoc(
          {
            role: 'guest',
            session: { ...session, interviewRuntime: { locked: true } } as never,
            isCollaborating: true,
          },
          kind,
        ),
      ).toBe(false);
    }
  });

  it('lets interview guests edit shared notes by default', () => {
    expect(
      canEditSubDoc(
        {
          role: 'guest',
          session: { kind: 'interview', interview: { hideHints: true, hideSolutions: true } },
          isCollaborating: true,
        },
        'notes',
      ),
    ).toBe(true);
  });

  it('locks notes for guests when the board lock is on', () => {
    expect(
      canEditSubDoc(
        {
          role: 'guest',
          session: {
            kind: 'interview',
            interview: { hideHints: true, hideSolutions: true },
            interviewRuntime: {
              timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
              locked: true,
              hostFollow: false,
              hostFrameFollow: false,
            },
          },
          isCollaborating: true,
        },
        'notes',
      ),
    ).toBe(false);
  });

  it('blocks spectators from notes', () => {
    expect(
      canEditSubDoc(
        { role: 'spectator', session: { kind: 'collab' }, isCollaborating: true },
        'notes',
      ),
    ).toBe(false);
  });

  it('defaults guest node moves to false in interview', () => {
    expect(
      canMoveCanvasNodes({
        role: 'guest',
        session: { kind: 'interview', interview: { hideHints: true, hideSolutions: true } },
        isCollaborating: true,
      }),
    ).toBe(false);
  });

  it('defaults guest node moves to false in freeform collab', () => {
    expect(
      canMoveCanvasNodes({
        role: 'guest',
        session: { kind: 'collab' },
        isCollaborating: true,
      }),
    ).toBe(false);
  });

  it('resolves a spectator sender from the spectator roster', () => {
    expect(
      resolveSubDocSenderRole('s1', {
        players: [{ id: 'h1', name: 'Host', role: 'host' }],
        spectators: [{ id: 's1', name: 'Watcher', role: 'spectator' }],
      }),
    ).toBe('spectator');
  });

  it('denies an unknown sender rather than treating it as a guest', () => {
    const role = resolveSubDocSenderRole('ghost', {
      players: [{ id: 'h1', name: 'Host', role: 'host' }],
      spectators: [],
    });
    expect(role).toBe('spectator');
    expect(
      canEditSubDoc({ role, session: { kind: 'collab' }, isCollaborating: true }, 'whiteboard'),
    ).toBe(false);
  });

  it('keeps seated players editable', () => {
    const players = [
      { id: 'h1', name: 'Host', role: 'host' as const },
      { id: 'g1', name: 'Guest', role: 'guest' as const },
    ];
    expect(resolveSubDocSenderRole('h1', { players, spectators: [] })).toBe('host');
    expect(resolveSubDocSenderRole('g1', { players, spectators: [] })).toBe('guest');
  });

  it('allows guest node moves only when guestCanMoveNodes is true', () => {
    expect(
      canMoveCanvasNodes(
        {
          role: 'guest',
          session: {
            kind: 'collab',
            interview: { hideHints: false, hideSolutions: false, guestCanMoveNodes: true },
          },
          isCollaborating: true,
        },
        { graphSync: true },
      ),
    ).toBe(true);
  });

  it('keeps guests view-only on the relay fallback even when moves are enabled', () => {
    const ctx = {
      role: 'guest' as const,
      session: {
        kind: 'interview' as const,
        interview: { hideHints: false, hideSolutions: false, guestCanMoveNodes: true },
      },
      isCollaborating: true,
    };
    expect(canMoveCanvasNodes(ctx, { graphSync: false })).toBe(false);
    // Default reads the env flag; vitest runs without a Hocuspocus URL.
    expect(canMoveCanvasNodes(ctx)).toBe(false);
  });

  it('never gates hosts or solo users on the transport', () => {
    expect(
      canMoveCanvasNodes(
        { role: 'host', session: { kind: 'interview' }, isCollaborating: true },
        { graphSync: false },
      ),
    ).toBe(true);
    expect(
      canMoveCanvasNodes(
        { role: null, session: { kind: 'solo' }, isCollaborating: false },
        { graphSync: false },
      ),
    ).toBe(true);
  });

  it('makes a collab room guest view-only while the host has the board locked', () => {
    const session = {
      kind: 'collab' as const,
      interviewRuntime: {
        timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
        locked: true,
        hostFollow: false,
        hostFrameFollow: false,
      },
    };
    expect(canEditSubDoc({ role: 'guest', session, isCollaborating: true }, 'whiteboard')).toBe(
      false,
    );
    expect(
      canMoveCanvasNodes({ role: 'guest', session, isCollaborating: true }, { graphSync: true }),
    ).toBe(false);
  });
});
