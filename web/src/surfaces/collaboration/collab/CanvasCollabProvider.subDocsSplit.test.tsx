/**
 * @vitest-environment happy-dom
 *
 * Shared panel interiors and the host's activity logs ride their own contexts.
 * On the main collab context every host keystroke and every inbound patch gave
 * the value a new identity, re-rendering all ~50 useCanvasCollab() consumers —
 * CanvasStage included — when only the panels and a few interview hooks read
 * them.
 */
import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { CanvasCollabProvider, useCanvasCollab } from './CanvasCollabProvider';
import { useCanvasHostActivity, useCanvasSubDocs, useSubDocsSelector } from './canvasCollabContext';
import { SUBDOC_TAG } from './protocol/subdocProtocol';
import { CANDIDATE_ACTIVITY_TAG } from './protocol/candidateActivityProtocol';
import type { NotesPayload } from './protocol/subdocProtocol';

const mocks = vi.hoisted(() => {
  const players = [
    { id: 'me', name: 'Host', role: 'host' },
    { id: 'g1', name: 'Guest', role: 'guest' },
  ];
  const noop = () => {};
  return {
    /** Overrides the provider's initial session kind (candidate activity is interview-only). */
    sessionKind: null as 'interview' | null,
    handlers: [] as ((data: unknown, fromId: string) => void)[],
    // Stable identities, as the real GameRoomProvider gives.
    room: {
      status: 'open',
      room: 'ROOM',
      role: 'host',
      self: players[0],
      players,
      spectators: [],
      send: noop,
      connect: noop,
      disconnect: noop,
      sharedState: null,
    },
  };
});

vi.mock('@/surfaces/collaboration/realtime', () => ({
  GameRoomProvider: ({ children }: { children: ReactNode }) => children,
  RoomCommsProvider: ({ children }: { children: ReactNode }) => children,
  RealtimeProfileBridge: ({ children }: { children: ReactNode }) => children,
  useGameRoom: () => ({
    ...mocks.room,
    subscribe: (fn: (data: unknown, fromId: string) => void) => {
      mocks.handlers.push(fn);
      return () => {
        mocks.handlers = mocks.handlers.filter((h) => h !== fn);
      };
    },
  }),
  fetchNewRoomCode: vi.fn(async () => null),
  makeRoomCode: () => 'ROOM',
  normalizeRoomCode: (c: string) => c.toUpperCase(),
}));

vi.mock('@/lib/session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/session')>();
  return {
    ...actual,
    defaultSession: (kind?: Parameters<typeof actual.defaultSession>[0]) =>
      actual.defaultSession(mocks.sessionKind ?? kind),
  };
});

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ profile: null }),
}));

function relay(data: unknown, fromId = 'g1') {
  act(() => {
    for (const h of mocks.handlers) h(data, fromId);
  });
}

describe('CanvasCollabProvider sub-doc and host-activity split', () => {
  it('a sub-doc patch re-renders that panel reader but not plain collab consumers', () => {
    const counts = { collab: 0, notes: 0, other: 0, subDocsApi: 0 };
    let api: ReturnType<typeof useCanvasCollab> | null = null;
    let notes: string | undefined;

    function CollabConsumer() {
      api = useCanvasCollab();
      counts.collab += 1;
      return null;
    }
    function NotesReader() {
      const store = useCanvasSubDocs();
      notes = (useSubDocsSelector(store, (docs) => docs.n1)?.payload as NotesPayload | undefined)
        ?.text;
      counts.notes += 1;
      return null;
    }
    function OtherPanelReader() {
      useSubDocsSelector(useCanvasSubDocs(), (docs) => docs.n2);
      counts.other += 1;
      return null;
    }
    function SubDocsApiConsumer() {
      useCanvasSubDocs();
      counts.subDocsApi += 1;
      return null;
    }

    render(
      <CanvasCollabProvider>
        <CollabConsumer />
        <NotesReader />
        <OtherPanelReader />
        <SubDocsApiConsumer />
      </CanvasCollabProvider>,
    );
    const apiBefore = api!;
    const before = { ...counts };

    relay({ [SUBDOC_TAG]: 'patch-notes', nodeId: 'n1', rev: 1, text: 'hello' });

    expect(notes).toBe('hello');
    expect(counts.notes).toBeGreaterThan(before.notes);
    expect(counts.other).toBe(before.other);
    expect(counts.subDocsApi).toBe(before.subDocsApi);
    expect(counts.collab).toBe(before.collab);
    expect(api).toBe(apiBefore);
    // Call-time readers of the main context still see the patch.
    expect((apiBefore.subDocs.n1?.payload as NotesPayload | undefined)?.text).toBe('hello');
  });

  it('a relayed candidate-activity beat re-renders the timeline reader but not plain collab consumers', () => {
    mocks.sessionKind = 'interview';
    const counts = { collab: 0 };
    let beats = 0;

    function CollabConsumer() {
      useCanvasCollab();
      counts.collab += 1;
      return null;
    }
    function TimelineReader() {
      beats = useCanvasHostActivity().hostCandidateActivity.length;
      return null;
    }

    try {
      render(
        <CanvasCollabProvider>
          <CollabConsumer />
          <TimelineReader />
        </CanvasCollabProvider>,
      );
      const collabBefore = counts.collab;

      relay({ [CANDIDATE_ACTIVITY_TAG]: 'code', nodeId: 'n1' });

      expect(beats).toBe(1);
      expect(counts.collab).toBe(collabBefore);
    } finally {
      mocks.sessionKind = null;
    }
  });
});
