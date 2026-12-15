/**
 * @vitest-environment happy-dom
 *
 * Board edits made while the document connection was down were held back from
 * the Y.Doc, and the first remote observe after the resync replaced the local
 * graph with the remote one — so they were discarded while the banner said they
 * were "staying on this device". The document now survives a reconnect, so
 * after the first sync the graph keeps writing into it and the CRDT merges.
 * Before the first sync nothing is written, as before.
 */
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Edge } from '@xyflow/react';
import * as Y from 'yjs';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useCanvasDocSync } from './useCanvasDocSync';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import { readCanvasGraph, writeCanvasDoc } from '../yjs/yjsCanvasBinding';

const mocks = vi.hoisted(() => ({
  role: 'host' as 'host' | 'guest',
  isCollaborating: true,
  doc: null as unknown,
  synced: false,
  status: 'connecting' as string,
}));

vi.mock('../CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    role: mocks.role,
    isCollaborating: mocks.isCollaborating,
    session: { kind: 'collab' },
    comments: [],
    setComments: () => undefined,
    broadcastSelection: () => undefined,
  }),
}));

vi.mock('@/surfaces/collaboration/realtime', () => ({
  useGameRoom: () => ({ publishState: () => false, sharedState: null }),
  usePublishState: () => undefined,
}));

vi.mock('../yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({
    doc: mocks.doc,
    mode: 'transport',
    status: mocks.status,
    synced: mocks.synced,
  }),
}));

vi.mock('../yjs/yjsConfig', () => ({
  yjsCanvasGraphEnabled: () => true,
  yjsSubdocsEnabled: () => true,
}));

vi.mock('@/lib/canvas/channelNodeDedupe', () => ({
  dedupeConsoleChannelNodes: (nodes: unknown) => nodes,
}));
vi.mock('@/lib/canvas/consoleChannels', () => ({
  channelFor: () => undefined,
}));

const NO_CURSORS = {};

function wrapper() {
  const store = createSubDocStore();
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

const node = (id: string, x = 0) =>
  ({ id, type: 'panel', position: { x, y: 0 }, data: { kind: 'viz' } }) as PanelFlowNode;
const EDGES: Edge[] = [];

function local(): Y.Doc {
  return mocks.doc as Y.Doc;
}

function ids(doc: Y.Doc): string[] {
  return readCanvasGraph(doc)
    .nodes.map((n) => n.id)
    .sort();
}

function renderDocSync(initial: PanelFlowNode[]) {
  const applied: PanelFlowNode[][] = [];
  const hook = renderHook(
    ({ nodes }: { nodes: PanelFlowNode[] }) =>
      useCanvasDocSync({
        nodes,
        edges: EDGES,
        setNodes: (next) => {
          if (Array.isArray(next)) applied.push(next);
        },
        setEdges: () => undefined,
      }),
    { initialProps: { nodes: initial }, wrapper: wrapper() },
  );
  return { ...hook, applied };
}

describe('useCanvasDocSync offline edits', () => {
  beforeEach(() => {
    mocks.role = 'host';
    mocks.isCollaborating = true;
    mocks.doc = new Y.Doc();
    mocks.synced = false;
    mocks.status = 'connecting';
  });

  it('writes nothing into a document that has not synced yet', () => {
    const { rerender } = renderDocSync([node('a')]);
    rerender({ nodes: [node('a'), node('b')] });
    expect(ids(local())).toEqual([]);
  });

  it('keeps writing board edits while the connection is down, so they merge on resync', async () => {
    // The room as the server holds it; the first sync lands it locally.
    const server = new Y.Doc();
    writeCanvasDoc(server, { nodes: [node('a')], edges: [], comments: [] });
    Y.applyUpdate(local(), Y.encodeStateAsUpdate(server));
    mocks.synced = true;
    mocks.status = 'connected';
    const { rerender, applied } = renderDocSync([node('a')]);

    // The document connection drops; the document and its sync state are kept.
    mocks.status = 'disconnected';
    rerender({ nodes: [node('a')] });
    rerender({ nodes: [node('a'), node('offline')] });
    expect(ids(local())).toEqual(['a', 'offline']);

    // A peer adds a panel meanwhile; the reconnect exchanges both sides.
    const peer = new Y.Doc();
    Y.applyUpdate(peer, Y.encodeStateAsUpdate(server));
    writeCanvasDoc(peer, { nodes: [node('a'), node('peer')], edges: [], comments: [] });
    // Remote updates arrive in a later task than the local write's echo guard.
    await act(async () => {});
    await act(async () => {
      Y.applyUpdate(local(), Y.encodeStateAsUpdate(peer));
      await Promise.resolve();
    });
    Y.applyUpdate(server, Y.encodeStateAsUpdate(local()));

    expect(ids(server)).toEqual(['a', 'offline', 'peer']);
    // …and the graph handed back to React kept the offline panel.
    expect(
      applied
        .at(-1)
        ?.map((n) => n.id)
        .sort(),
    ).toEqual(['a', 'offline', 'peer']);
  });

  it('lets the host keep writing through a relay-socket blip', () => {
    mocks.synced = true;
    mocks.status = 'connected';
    const { rerender } = renderDocSync([node('a')]);
    expect(ids(local())).toEqual(['a']);

    mocks.isCollaborating = false;
    rerender({ nodes: [node('a'), node('b')] });
    expect(ids(local())).toEqual(['a', 'b']);
  });

  it('holds a guest’s graph write until the relay, and its permissions, are back', () => {
    mocks.role = 'guest';
    const server = new Y.Doc();
    writeCanvasDoc(server, { nodes: [node('a')], edges: [], comments: [] });
    Y.applyUpdate(local(), Y.encodeStateAsUpdate(server));
    mocks.synced = true;
    mocks.status = 'connected';
    const { rerender } = renderDocSync([node('a')]);

    mocks.isCollaborating = false;
    rerender({ nodes: [node('a', 120)] });
    expect(readCanvasGraph(local()).nodes[0]?.position.x).toBe(0);

    mocks.isCollaborating = true;
    rerender({ nodes: [node('a', 120)] });
    expect(readCanvasGraph(local()).nodes[0]?.position.x).toBe(120);
  });

  it('keeps following remote changes while the relay socket is down', async () => {
    mocks.role = 'guest';
    mocks.synced = true;
    mocks.status = 'connected';
    const server = new Y.Doc();
    writeCanvasDoc(server, { nodes: [node('a')], edges: [], comments: [] });
    Y.applyUpdate(local(), Y.encodeStateAsUpdate(server));
    const { rerender, applied } = renderDocSync([node('a')]);

    mocks.isCollaborating = false;
    rerender({ nodes: [node('a')] });
    writeCanvasDoc(server, { nodes: [node('a'), node('host-added')], edges: [], comments: [] });
    await act(async () => {});
    await act(async () => {
      Y.applyUpdate(local(), Y.encodeStateAsUpdate(server));
      await Promise.resolve();
    });

    expect(
      applied
        .at(-1)
        ?.map((n) => n.id)
        .sort(),
    ).toEqual(['a', 'host-added']);
  });
});
