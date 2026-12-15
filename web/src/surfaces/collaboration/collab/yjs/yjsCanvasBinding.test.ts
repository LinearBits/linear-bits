import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { bindYjsCanvasMaps } from './yjsCanvasDoc';
import {
  observeCanvasDoc,
  readCanvasComments,
  readCanvasGraph,
  writeCanvasComments,
  writeCanvasDoc,
  writeCanvasGraph,
  type CanvasDocLive,
} from './yjsCanvasBinding';
import type { CanvasComment } from '../protocol/collabProtocol';
import { bindSubdocRoot, readSubdocPanel, writeWhiteboardSubdoc } from './yjsSubdocBinding';
import type { WhiteboardPayload } from '../protocol/subdocProtocol';

const crash = vi.hoisted(() => ({ reportCrash: vi.fn() }));
vi.mock('@/lib/telemetry/crashReporter', () => crash);

/** Ship each side's missing updates to the other. */
const exchange = (a: Y.Doc, b: Y.Doc) => {
  const fromA = Y.encodeStateAsUpdate(a, Y.encodeStateVector(b));
  const fromB = Y.encodeStateAsUpdate(b, Y.encodeStateVector(a));
  Y.applyUpdate(b, fromA);
  Y.applyUpdate(a, fromB);
};

describe('writeCanvasDoc', () => {
  it("keeps each viewer's selection and gesture flags out of the shared doc", () => {
    const doc = new Y.Doc();
    const base = {
      id: 'a',
      type: 'panel' as const,
      position: { x: 0, y: 0 },
      data: { kind: 'test', title: 'A' },
    };
    writeCanvasDoc(doc, {
      nodes: [{ ...base, selected: true, resizing: true }],
      edges: [],
      comments: [],
    });
    const [shared] = readCanvasGraph(doc).nodes;
    expect(shared).not.toHaveProperty('selected');
    expect(shared).not.toHaveProperty('resizing');

    // Deselecting, or the flag-only change that ends a resize, ships nothing.
    const update = vi.fn();
    doc.on('update', update);
    writeCanvasDoc(doc, {
      nodes: [{ ...base, selected: false, resizing: false }],
      edges: [],
      comments: [],
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('updates only changed entities', () => {
    const doc = new Y.Doc();
    const maps = bindYjsCanvasMaps(doc);
    const changedNodeIds: string[][] = [];
    const nodeObserver = vi.fn();
    maps.nodes.observeDeep((events) => {
      changedNodeIds.push(
        events.flatMap((event) =>
          event.target === maps.nodes ? [...event.changes.keys.keys()] : [String(event.path[0])],
        ),
      );
      nodeObserver();
    });
    const edgeObserver = vi.fn();
    maps.edges.observe(edgeObserver);

    const first: CanvasDocLive = {
      nodes: [
        {
          id: 'a',
          type: 'panel' as const,
          position: { x: 0, y: 0 },
          data: { kind: 'test', title: 'A' },
        },
        {
          id: 'b',
          type: 'panel' as const,
          position: { x: 10, y: 10 },
          data: { kind: 'test', title: 'B' },
        },
      ],
      edges: [{ id: 'edge', source: 'a', target: 'b' }],
      comments: [],
    };
    writeCanvasDoc(doc, first);
    nodeObserver.mockClear();
    edgeObserver.mockClear();
    changedNodeIds.length = 0;

    writeCanvasDoc(doc, {
      ...first,
      nodes: [first.nodes[0]!, { ...first.nodes[1]!, position: { x: 20, y: 10 } }],
    });

    expect(nodeObserver).toHaveBeenCalledOnce();
    expect(changedNodeIds).toEqual([['b']]);
    expect(edgeObserver).not.toHaveBeenCalled();
  });

  it('emits no Yjs update for an equivalent document', () => {
    const doc = new Y.Doc();
    const update = vi.fn();
    doc.on('update', update);
    const live: CanvasDocLive = {
      nodes: [
        {
          id: 'a',
          type: 'panel' as const,
          position: { x: 1, y: 2 },
          data: { kind: 'test', title: 'A' },
        },
      ],
      edges: [],
      comments: [],
    };
    writeCanvasDoc(doc, live);
    update.mockClear();

    writeCanvasDoc(doc, structuredClone(live));

    expect(update).not.toHaveBeenCalled();
  });

  it('never stringifies a shared sub-doc payload to prove a node unchanged', () => {
    const doc = new Y.Doc();
    const subDoc = {
      nodeId: 'wb',
      kind: 'whiteboard' as const,
      rev: 3,
      payload: { elements: [{ id: 'e1' }] },
    };
    const node = {
      id: 'wb',
      type: 'panel' as const,
      position: { x: 0, y: 0 },
      data: { kind: 'whiteboard', title: 'Board', subDoc },
    };
    writeCanvasDoc(doc, { nodes: [node], edges: [], comments: [] });
    const update = vi.fn();
    doc.on('update', update);
    const stringify = vi.spyOn(JSON, 'stringify');

    try {
      // React Flow's selection/move spreads: new node + data objects, same payload.
      writeCanvasDoc(doc, {
        nodes: [{ ...node, data: { ...node.data, extra: undefined } as typeof node.data }],
        edges: [],
        comments: [],
      });
      // Anything that reaches the payload counts: the old check stringified the
      // whole node, which serialises `data.subDoc` along with it.
      const reaches = (value: unknown, depth: number): boolean =>
        value === subDoc ||
        (depth > 0 &&
          value !== null &&
          typeof value === 'object' &&
          Object.values(value).some((v) => reaches(v, depth - 1)));
      expect(stringify.mock.calls.some(([value]) => reaches(value, 3))).toBe(false);
    } finally {
      stringify.mockRestore();
    }
    expect(update).not.toHaveBeenCalled();

    writeCanvasDoc(doc, {
      nodes: [{ ...node, data: { ...node.data, subDoc: { ...subDoc, rev: 4 } } }],
      edges: [],
      comments: [],
    });
    expect(update).toHaveBeenCalledOnce();
  });
});

describe('writeCanvasDoc with sub-doc transport', () => {
  const board = { nodeId: 'wb', kind: 'whiteboard' as const, rev: 2 };
  const wbNode = (elements: { id: string }[]) => ({
    id: 'wb',
    type: 'panel' as const,
    position: { x: 0, y: 0 },
    data: { kind: 'whiteboard', title: 'Board', subDoc: { ...board, payload: { elements } } },
  });

  it('leaves panel content out of node entries, so an edit does not rewrite the node', () => {
    const doc = new Y.Doc();
    writeCanvasDoc(
      doc,
      { nodes: [wbNode([{ id: 'e1' }])], edges: [], comments: [] },
      {
        omitSubDocs: true,
      },
    );
    expect(readCanvasGraph(doc).nodes[0]!.data).toEqual({ kind: 'whiteboard', title: 'Board' });

    const update = vi.fn();
    doc.on('update', update);
    writeCanvasDoc(
      doc,
      { nodes: [wbNode([{ id: 'e1' }, { id: 'e2' }])], edges: [], comments: [] },
      {
        omitSubDocs: true,
      },
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('seeds content only for panels the room has no entry for', () => {
    const doc = new Y.Doc();
    const opts = { omitSubDocs: true, seedSubDocs: true };
    writeCanvasDoc(doc, { nodes: [wbNode([{ id: 'e1' }])], edges: [], comments: [] }, opts);
    const seeded = readSubdocPanel(doc, 'wb');
    expect(seeded?.rev).toBe(2);
    expect((seeded?.payload as WhiteboardPayload).elements.map((e) => e.id)).toEqual(['e1']);

    // A peer emptied the board: stale node data must not bring the strokes back.
    writeWhiteboardSubdoc(doc, 'wb', { elements: [] }, 3, ['e1']);
    writeCanvasDoc(doc, { nodes: [wbNode([{ id: 'e1' }])], edges: [], comments: [] }, opts);
    expect((readSubdocPanel(doc, 'wb')?.payload as WhiteboardPayload).elements).toEqual([]);
  });

  it('releases panel subdocuments when a canvas write removes their nodes', () => {
    const doc = new Y.Doc();
    const opts = { omitSubDocs: true, seedSubDocs: true };
    writeCanvasDoc(doc, { nodes: [wbNode([{ id: 'old' }])], edges: [], comments: [] }, opts);
    expect(bindSubdocRoot(doc).has('wb')).toBe(true);

    writeCanvasDoc(doc, { nodes: [], edges: [], comments: [] }, opts);
    expect(bindSubdocRoot(doc).has('wb')).toBe(false);

    writeCanvasDoc(doc, { nodes: [wbNode([{ id: 'fresh' }])], edges: [], comments: [] }, opts);
    expect((readSubdocPanel(doc, 'wb')?.payload as WhiteboardPayload).elements).toEqual([
      { id: 'fresh' },
    ]);
  });

  it('releases panel subdocuments when a graph write removes their nodes', () => {
    const doc = new Y.Doc();
    writeCanvasDoc(
      doc,
      { nodes: [wbNode([{ id: 'old' }])], edges: [], comments: [] },
      { omitSubDocs: true, seedSubDocs: true },
    );
    writeCanvasGraph(doc, { nodes: [], edges: [] });
    expect(bindSubdocRoot(doc).has('wb')).toBe(false);
  });

  it('does not seed empty payloads or mismatched kinds', () => {
    const doc = new Y.Doc();
    const mismatched = {
      ...wbNode([{ id: 'e1' }]),
      id: 'n',
      data: { ...wbNode([]).data, kind: 'notes' },
    };
    writeCanvasDoc(
      doc,
      { nodes: [wbNode([]), mismatched], edges: [], comments: [] },
      {
        seedSubDocs: true,
      },
    );
    expect(bindSubdocRoot(doc).size).toBe(0);
  });
});

describe('canvas comment threads', () => {
  const thread = (replies: CanvasComment['replies'] = [], resolved = false): CanvasComment => ({
    id: 'c1',
    authorId: 'host',
    authorName: 'Host',
    text: 'Why a heap here?',
    x: 10,
    y: 20,
    at: 1,
    resolved,
    replies,
  });
  const reply = (id: string, authorId: string, at: number) => ({
    id,
    authorId,
    authorName: authorId,
    text: `${authorId} says`,
    at,
  });
  /** Two peers of one room, each holding the other's state so far. */
  function peers() {
    const a = new Y.Doc();
    const b = new Y.Doc();
    writeCanvasComments(a, [thread()]);
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    return { a, b };
  }
  it('keeps both of two replies written to one thread at once', () => {
    const { a, b } = peers();
    writeCanvasComments(a, [thread([reply('ra', 'ana', 2)])]);
    writeCanvasComments(b, [thread([reply('rb', 'ben', 3)])]);
    exchange(a, b);
    for (const doc of [a, b]) {
      const [only] = readCanvasComments(doc);
      expect(only?.replies.map((item) => item.id)).toEqual(['ra', 'rb']);
    }
  });

  it('keeps a reply written while someone else resolved the thread', () => {
    const { a, b } = peers();
    writeCanvasComments(a, [thread([], true)]);
    writeCanvasComments(b, [thread([reply('rb', 'ben', 3)])]);
    exchange(a, b);
    const [only] = readCanvasComments(a);
    expect(only?.resolved).toBe(true);
    expect(only?.replies.map((item) => item.id)).toEqual(['rb']);
  });

  // A Y.Map iterates in the order this client integrated its keys: live peers
  // could disagree, and a reload regrouped threads by the session that wrote
  // them (all of one writer's, then all of the other's).
  it('lists threads oldest first, the same on every peer and after a reload', () => {
    const a = new Y.Doc();
    a.clientID = 100;
    const b = new Y.Doc();
    b.clientID = 900;
    const pin = (id: string, at: number): CanvasComment => ({ ...thread(), id, at });
    const ana: CanvasComment[] = [];
    const ben: CanvasComment[] = [];
    ana.push(pin('first', 1));
    writeCanvasComments(a, ana);
    exchange(a, b);
    ben.push(pin('second', 2));
    writeCanvasComments(b, ben);
    exchange(a, b);
    ana.push(pin('third', 3));
    writeCanvasComments(a, ana);
    exchange(a, b);
    ben.push(pin('fourth', 4));
    writeCanvasComments(b, ben);
    exchange(a, b);
    const reloaded = new Y.Doc();
    Y.applyUpdate(reloaded, Y.encodeStateAsUpdate(a));
    for (const doc of [a, b, reloaded]) {
      expect(readCanvasComments(doc).map((c) => c.id)).toEqual([
        'first',
        'second',
        'third',
        'fourth',
      ]);
    }
  });

  it("drops a removed thread's replies with it", () => {
    const doc = new Y.Doc();
    writeCanvasComments(doc, [thread([reply('ra', 'ana', 2)])]);
    writeCanvasComments(doc, []);
    expect(readCanvasComments(doc)).toEqual([]);
    expect(bindYjsCanvasMaps(doc).commentReplies.size).toBe(0);
  });

  it("keeps a peer's new pin when a comments-only writer replies from a stale list", () => {
    const { a, b } = peers();
    const pin: CanvasComment = { ...thread(), id: 'c2', authorId: 'ana', text: 'And here?' };
    writeCanvasComments(a, [thread(), pin]);
    // The pin is in b's document, not yet in b's comment list.
    exchange(a, b);
    writeCanvasComments(b, [thread([reply('rb', 'ben', 3)])]);
    exchange(a, b);
    for (const doc of [a, b]) {
      const comments = readCanvasComments(doc);
      expect(comments.map((comment) => comment.id).sort()).toEqual(['c1', 'c2']);
      expect(comments.find((comment) => comment.id === 'c1')?.replies.map((r) => r.id)).toEqual([
        'rb',
      ]);
    }
  });

  it('does not bring back a pin a peer removed', () => {
    const { a, b } = peers();
    writeCanvasComments(b, [thread()]);
    writeCanvasComments(a, []);
    exchange(a, b);
    // b's list still holds the pin, unchanged.
    writeCanvasComments(b, [thread()]);
    exchange(a, b);
    expect(readCanvasComments(a)).toEqual([]);
    expect(readCanvasComments(b)).toEqual([]);
  });

  it("removes a peer's reply along with the thread it answered", () => {
    const { a, b } = peers();
    writeCanvasComments(b, [thread([reply('rb', 'ben', 3)])]);
    // The reply is in a's document, not yet in a's list, when a removes the thread.
    exchange(a, b);
    writeCanvasComments(a, []);
    exchange(a, b);
    expect(bindYjsCanvasMaps(a).commentReplies.size).toBe(0);
    expect(bindYjsCanvasMaps(b).commentReplies.size).toBe(0);
  });
});

describe('concurrent graph writes from two peers', () => {
  const panel = (
    id: string,
    fields: Partial<PanelFlowNode> = {},
    data: Record<string, unknown> = {},
  ): PanelFlowNode => ({
    id,
    type: 'panel',
    position: { x: 0, y: 0 },
    ...fields,
    data: { kind: 'notes', title: id, ...data },
  });
  const live = (nodes: PanelFlowNode[]): CanvasDocLive => ({ nodes, edges: [], comments: [] });
  /** A room both peers have synced, each having written the graph once. */
  function room(nodes: PanelFlowNode[]) {
    const a = new Y.Doc();
    const b = new Y.Doc();
    writeCanvasDoc(a, live(nodes));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    writeCanvasDoc(b, live(nodes));
    return { a, b };
  }
  const ids = (doc: Y.Doc) =>
    readCanvasGraph(doc)
      .nodes.map((node) => node.id)
      .sort();
  const nodeOf = (doc: Y.Doc, id: string) => readCanvasGraph(doc).nodes.find((n) => n.id === id);

  it('keeps a rename and a resize made to one panel at once', () => {
    const base = panel('p', { width: 300, height: 200 });
    const { a, b } = room([base]);
    writeCanvasDoc(a, live([{ ...base, data: { ...base.data, title: 'Renamed' } }]));
    writeCanvasDoc(b, live([{ ...base, width: 480, height: 320 }]));
    exchange(a, b);
    for (const doc of [a, b]) {
      const node = nodeOf(doc, 'p');
      expect(node?.data.title).toBe('Renamed');
      expect([node?.width, node?.height]).toEqual([480, 320]);
    }
  });

  it('keeps a panel one peer added while the other moved another', () => {
    const { a, b } = room([panel('p')]);
    writeCanvasDoc(a, live([panel('p'), panel('x')]));
    writeCanvasDoc(b, live([panel('p', { position: { x: 90, y: 0 } })]));
    exchange(a, b);
    for (const doc of [a, b]) {
      expect(ids(doc)).toEqual(['p', 'x']);
      expect(nodeOf(doc, 'p')?.position.x).toBe(90);
    }
  });

  it("does not delete a peer's panel the writer's graph has not caught up with", () => {
    const { a, b } = room([panel('p')]);
    writeCanvasDoc(a, live([panel('p'), panel('x')]));
    // x is in b's document; b's graph (and so its next write) does not have it yet.
    exchange(a, b);
    writeCanvasDoc(b, live([panel('p', { position: { x: 90, y: 0 } })]));
    exchange(a, b);
    for (const doc of [a, b]) expect(ids(doc)).toEqual(['p', 'x']);
  });

  it("does not revert a peer's edit with the writer's stale copy of the panel", () => {
    const { a, b } = room([panel('p'), panel('q')]);
    writeCanvasDoc(a, live([panel('p', {}, { title: 'Renamed' }), panel('q')]));
    exchange(a, b);
    writeCanvasDoc(b, live([panel('p'), panel('q', { position: { x: 50, y: 0 } })]));
    exchange(a, b);
    for (const doc of [a, b]) {
      expect(nodeOf(doc, 'p')?.data.title).toBe('Renamed');
      expect(nodeOf(doc, 'q')?.position.x).toBe(50);
    }
  });

  it('does not bring back a panel a peer deleted', () => {
    const { a, b } = room([panel('p'), panel('q')]);
    writeCanvasDoc(a, live([panel('p')]));
    exchange(a, b);
    writeCanvasDoc(b, live([panel('p', { position: { x: 5, y: 0 } }), panel('q')]));
    exchange(a, b);
    for (const doc of [a, b]) expect(ids(doc)).toEqual(['p']);
  });

  it('deletes a panel the writer removed', () => {
    const { a, b } = room([panel('p'), panel('q')]);
    writeCanvasDoc(b, live([panel('p')]));
    exchange(a, b);
    for (const doc of [a, b]) expect(ids(doc)).toEqual(['p']);
  });

  it('hands back the same node object while its entry is unchanged', () => {
    const doc = new Y.Doc();
    writeCanvasDoc(doc, live([panel('p'), panel('q')]));
    const [p1] = readCanvasGraph(doc).nodes;
    writeCanvasDoc(doc, live([panel('p'), panel('q', { position: { x: 7, y: 0 } })]));
    const [p2] = readCanvasGraph(doc).nodes;
    expect(p2).toBe(p1);
  });
});

describe('malformed shared entries', () => {
  const good = {
    id: 'good',
    type: 'panel' as const,
    position: { x: 0, y: 0 },
    data: { kind: 'notes', title: 'Notes' },
  };

  it('skips a node, edge or comment no reader could render, and reports it once', () => {
    crash.reportCrash.mockClear();
    const doc = new Y.Doc();
    writeCanvasDoc(doc, { nodes: [good], edges: [], comments: [] });
    const maps = bindYjsCanvasMaps(doc);
    maps.nodes.set('bare', { id: 'bare' } as never);
    maps.nodes.set('fields', new Y.Map<unknown>([['id', 'fields']]));
    maps.edges.set('e', { id: 'e', source: 'good' } as never);
    maps.comments.set('c', { id: 'c', text: 'no position' } as never);

    expect(readCanvasGraph(doc)).toEqual({ nodes: [good], edges: [] });
    expect(readCanvasComments(doc)).toEqual([]);
    readCanvasGraph(doc);
    expect(crash.reportCrash).toHaveBeenCalledTimes(4);
  });

  it('keeps every peer following the room after one writes a malformed node', () => {
    const doc = new Y.Doc();
    const seen: string[][] = [];
    const stop = observeCanvasDoc(doc, (state) => seen.push(state.nodes.map((n) => n.id)));
    const peer = new Y.Doc();
    bindYjsCanvasMaps(peer).nodes.set('bad', { id: 'bad' } as never);
    expect(() => Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer))).not.toThrow();
    writeCanvasDoc(peer, { nodes: [good], edges: [], comments: [] });
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer));
    stop();
    expect(seen.at(-1)).toEqual(['good']);
  });

  it('reports one transaction once, however many of its maps it touched', () => {
    const doc = new Y.Doc();
    const onChange = vi.fn();
    const stop = observeCanvasDoc(doc, onChange);
    expect(onChange).toHaveBeenCalledTimes(1);
    const peer = new Y.Doc();
    writeCanvasDoc(peer, {
      nodes: [good],
      edges: [{ id: 'e1', source: 'good', target: 'good' }],
      comments: [
        {
          id: 'c1',
          authorId: 'host',
          authorName: 'Host',
          text: 'Here',
          x: 0,
          y: 0,
          at: 1,
          resolved: false,
          replies: [{ id: 'r1', authorId: 'host', authorName: 'Host', text: 'And', at: 2 }],
        },
      ],
    });
    // Nodes, edges, comments and replies in a single update.
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer));
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({
      nodes: [{ id: 'good' }],
      edges: [{ id: 'e1' }],
      comments: [{ id: 'c1', replies: [{ id: 'r1' }] }],
    });
    stop();
  });

  it('reports an observer that throws instead of throwing into Yjs', () => {
    crash.reportCrash.mockClear();
    const doc = new Y.Doc();
    const stop = observeCanvasDoc(doc, (state) => {
      if (state.nodes.length > 0) throw new Error('render failed');
    });
    expect(() => writeCanvasDoc(doc, { nodes: [good], edges: [], comments: [] })).not.toThrow();
    stop();
    expect(crash.reportCrash).toHaveBeenCalledWith(expect.any(Error), {
      where: 'yjs-canvas-observe',
    });
  });
});
