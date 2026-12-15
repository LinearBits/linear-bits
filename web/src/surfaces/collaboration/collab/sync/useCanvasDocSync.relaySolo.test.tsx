/**
 * @vitest-environment happy-dom
 *
 * On the relay fallback only a collaborating host publishes canvas content, so
 * only it should pay for the content signature — docSignature stringifies each
 * node twice, and a solo canvas in a relay build ran it on every nodes change.
 */
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useCanvasDocSync } from './useCanvasDocSync';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import { snapshotFromPayload } from '../protocol/subdocMerge';

const mocks = vi.hoisted(() => ({
  role: null as 'host' | 'guest' | null,
  isCollaborating: false,
  docSignature: vi.fn(),
}));

vi.mock('../CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    role: mocks.role,
    isCollaborating: mocks.isCollaborating,
    session: { kind: 'solo' },
    comments: [],
    setComments: () => undefined,
    broadcastSelection: () => undefined,
  }),
}));

vi.mock('@/surfaces/collaboration/realtime', () => ({
  useGameRoom: () => ({ publishState: () => undefined, sharedState: null }),
  usePublishState: () => undefined,
}));

vi.mock('../yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: null, mode: 'off', status: 'idle' }),
}));

// A relay build: neither the canvas graph nor the sub-docs ride Yjs.
vi.mock('../yjs/yjsConfig', () => ({
  yjsCanvasGraphEnabled: () => false,
  yjsSubdocsEnabled: () => false,
}));

vi.mock('../protocol/canvasDoc', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../protocol/canvasDoc')>();
  mocks.docSignature.mockImplementation(actual.docSignature);
  return { ...actual, docSignature: mocks.docSignature };
});

vi.mock('@/lib/canvas/channelNodeDedupe', () => ({
  dedupeConsoleChannelNodes: (nodes: unknown) => nodes,
}));
vi.mock('@/lib/canvas/consoleChannels', () => ({
  channelFor: () => undefined,
}));

const NO_CURSORS = {};

function subDocsWrapper(store: ReturnType<typeof createSubDocStore>) {
  const api: CanvasSubDocsApi = {
    getSubDocs: store.get,
    subscribeSubDocs: store.subscribe,
    setSubDocs: store.set,
    updateSubDocPayload: () => undefined,
    getSubDocCursors: () => NO_CURSORS,
    subscribeSubDocCursors: () => () => undefined,
    emitSubDoc: () => undefined,
    registerRelayFlush: () => () => undefined,
  };
  return ({ children }: { children: ReactNode }) => (
    <CanvasSubDocsContext.Provider value={api}>{children}</CanvasSubDocsContext.Provider>
  );
}

const node = (id: string, x: number) =>
  ({ id, type: 'panel', position: { x, y: 0 }, data: { kind: 'notes' } }) as PanelFlowNode;
const EDGES: Edge[] = [];

function renderDocSync(
  store = createSubDocStore(),
  initialNodes: PanelFlowNode[] = [node('a', 0)],
) {
  return renderHook(
    ({ nodes }: { nodes: PanelFlowNode[] }) =>
      useCanvasDocSync({
        nodes,
        edges: EDGES,
        setNodes: () => undefined,
        setEdges: () => undefined,
      }),
    { initialProps: { nodes: initialNodes }, wrapper: subDocsWrapper(store) },
  );
}

describe('useCanvasDocSync content signature', () => {
  beforeEach(() => {
    mocks.docSignature.mockClear();
  });

  it('skips the signature on a solo canvas in a relay build', () => {
    mocks.role = null;
    mocks.isCollaborating = false;
    const { rerender } = renderDocSync();
    rerender({ nodes: [node('a', 40)] });
    rerender({ nodes: [node('a', 80), node('b', 0)] });
    expect(mocks.docSignature).not.toHaveBeenCalled();
  });

  it('skips it for a guest, who never publishes content', () => {
    mocks.role = 'guest';
    mocks.isCollaborating = true;
    const { rerender } = renderDocSync();
    rerender({ nodes: [node('a', 40)] });
    expect(mocks.docSignature).not.toHaveBeenCalled();
  });

  it('still signs every nodes change for a collaborating host', () => {
    mocks.role = 'host';
    mocks.isCollaborating = true;
    const { rerender } = renderDocSync();
    const initial = mocks.docSignature.mock.calls.length;
    expect(initial).toBeGreaterThan(0);
    rerender({ nodes: [node('a', 40)] });
    expect(mocks.docSignature.mock.calls.length).toBeGreaterThan(initial);
  });

  it('releases snapshots of removed nodes while keeping live and unseen panels', () => {
    mocks.role = 'guest';
    mocks.isCollaborating = true;
    const store = createSubDocStore();
    const a = snapshotFromPayload('a', 'notes', 1, { text: 'a' });
    const b = snapshotFromPayload('b', 'notes', 1, { text: 'b' });
    const unseen = snapshotFromPayload('unseen', 'notes', 1, { text: 'later' });
    store.set({ a, b, unseen });
    const { rerender } = renderDocSync(store, [node('a', 0), node('b', 0)]);

    const untouched = store.get();
    rerender({ nodes: [node('a', 40), node('b', 0)] });
    expect(store.get()).toBe(untouched);

    rerender({ nodes: [node('b', 0)] });
    expect(store.get()).toEqual({ b, unseen });
    expect(store.live).toEqual({ b, unseen });
  });
});
