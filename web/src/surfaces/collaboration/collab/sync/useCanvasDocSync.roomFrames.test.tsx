/**
 * @vitest-environment happy-dom
 *
 * The canvas stage runs useCanvasDocSync, which used to read the room context
 * for `publishState` and `sharedState`. That context changes with every relay
 * state frame — a session republish, a toolkit or poker tool's state — so each
 * one re-rendered the whole stage, though nothing on the board had changed. It
 * now reads the room's state through the collab provider's store, selecting
 * only the canvas a relay guest mirrors.
 *
 * Mounted on the real room provider over a fake socket: a mocked room hook is
 * no context, and would not show the re-render at all.
 */
import { act, render } from '@testing-library/react';
import type { Edge } from '@xyflow/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useGameRoom, type GameRoomApi } from '@/surfaces/collaboration/realtime';
import { CanvasCollabProvider } from '../CanvasCollabProvider';
import { useCanvasDocSync } from './useCanvasDocSync';

const AUTH = vi.hoisted(() => ({
  userId: 'u-ada',
  isAnonymous: false,
  impersonating: false,
  loading: false,
  profile: null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => AUTH,
  useAuthOptional: () => AUTH,
}));

// The document transport is out of the picture: one stable value, as the live
// hook's memo gives between its own changes.
const YJS = vi.hoisted(() => ({
  doc: null,
  mode: 'off',
  status: 'idle',
  synced: false,
  rejoin: false,
  admissionPending: false,
  lockPending: false,
  kicked: false,
  ended: false,
  persistenceError: null,
  retry: () => {},
  mirrorSnapshots: () => {},
  writeGraph: () => {},
}));
vi.mock('../yjs/useYjsCanvasCollab', () => ({ useYjsCanvasCollab: () => YJS }));

// A relay build: the canvas rides the host's envelope, which a guest mirrors.
vi.mock('../yjs/yjsConfig', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../yjs/yjsConfig')>()),
  yjsCanvasGraphEnabled: () => false,
  yjsSubdocsEnabled: () => false,
}));

class FakeSocket {
  static readonly OPEN = 1;
  static last: FakeSocket | null = null;
  readyState = 0;
  bufferedAmount = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.last = this;
  }

  send(): void {}

  close(): void {
    this.readyState = 3;
  }

  open(): void {
    this.readyState = FakeSocket.OPEN;
    act(() => this.onopen?.());
  }

  deliver(message: unknown): void {
    act(() => this.onmessage?.({ data: JSON.stringify(message) }));
  }
}

const HOST = { id: 'c1', name: 'Host', role: 'host' };
const GUEST = { id: 'c2', name: 'Ada', role: 'guest' };
const SESSION = { kind: 'collab' };

const NODES: PanelFlowNode[] = [];
const EDGES: Edge[] = [];
const appliedNodes: PanelFlowNode[][] = [];
const setNodes = (next: PanelFlowNode[] | ((prev: PanelFlowNode[]) => PanelFlowNode[])) => {
  appliedNodes.push(typeof next === 'function' ? next(NODES) : next);
};
const setEdges = () => {};

let stageRenders = 0;
/** Stands in for the canvas stage: renders once per thing it reacts to. */
function Stage() {
  stageRenders += 1;
  useCanvasDocSync({ nodes: NODES, edges: EDGES, setNodes, setEdges });
  return null;
}

let room: GameRoomApi | null = null;
function RoomHandle() {
  room = useGameRoom();
  return null;
}

// Created once: a new element would re-render the stage on its own.
const stage = <Stage />;
const handle = <RoomHandle />;

function joinAsGuest() {
  render(
    <CanvasCollabProvider>
      {handle}
      {stage}
    </CanvasCollabProvider>,
  );
  act(() => room!.connect('ABCDEFGHJKLM', 'Ada'));
  const socket = FakeSocket.last!;
  socket.open();
  socket.deliver({
    t: 'welcome',
    self: GUEST,
    players: [HOST, GUEST],
    spectators: [],
    capacity: 10,
    state: { v: 1, session: SESSION },
  });
  return socket;
}

describe('useCanvasDocSync and relay state frames', () => {
  beforeEach(() => {
    vi.stubGlobal('WebSocket', FakeSocket);
    stageRenders = 0;
    appliedNodes.length = 0;
    room = null;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not re-render the stage for a frame that leaves the board alone', () => {
    const socket = joinAsGuest();
    const settled = stageRenders;

    // The host republishes its session, and a tool rides the envelope.
    for (let n = 0; n < 5; n += 1) {
      socket.deliver({ t: 'state', d: { v: 1, session: SESSION, toolkit: { votes: n } } });
    }
    expect(stageRenders).toBe(settled);
    expect(appliedNodes).toEqual([]);
  });

  it('still mirrors the board a relay host publishes, re-rendering for that frame', () => {
    const socket = joinAsGuest();
    const settled = stageRenders;
    const node = {
      id: 'n1',
      type: 'panel',
      position: { x: 0, y: 0 },
      data: { kind: 'notes', title: 'Notes' },
    };
    socket.deliver({
      t: 'state',
      d: {
        v: 1,
        session: SESSION,
        canvas: {
          v: 1,
          rev: 1,
          nodes: [node],
          edges: [],
          removedPanels: [],
          removedEdges: [],
          comments: [],
        },
      },
    });
    expect(stageRenders).toBeGreaterThan(settled);
    expect(appliedNodes.at(-1)?.map((n) => n.id)).toEqual(['n1']);

    // A tool republishing the envelope repeats the same revision under a new
    // identity, and a session-only frame carries none: neither costs the stage.
    const afterBoard = stageRenders;
    const applied = appliedNodes.length;
    socket.deliver({
      t: 'state',
      d: {
        v: 1,
        session: SESSION,
        canvas: {
          v: 1,
          rev: 1,
          nodes: [node],
          edges: [],
          removedPanels: [],
          removedEdges: [],
          comments: [],
        },
        toolkit: { votes: 1 },
      },
    });
    socket.deliver({ t: 'state', d: { v: 1, session: SESSION } });
    expect(stageRenders).toBe(afterBoard);
    expect(appliedNodes).toHaveLength(applied);
  });
});
