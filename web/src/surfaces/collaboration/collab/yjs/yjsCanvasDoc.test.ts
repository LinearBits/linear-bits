import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { CanvasDoc } from '../protocol/collabProtocol';
import {
  applyYjsCanvasState,
  bindYjsCanvasMaps,
  encodeYjsCanvasState,
  readYjsCanvasDoc,
  seedYjsCanvasDoc,
} from './yjsCanvasDoc';
import {
  observeCanvasGraph,
  readCanvasGraph,
  writeCanvasComments,
  writeCanvasDoc,
  writeCanvasGraph,
} from './yjsCanvasBinding';
import { bindSubdocRoot, writeNotesSubdoc } from './yjsSubdocBinding';

const sampleDoc = (): CanvasDoc => ({
  v: 1,
  rev: 3,
  nodes: [
    {
      id: 'n1',
      type: 'panel',
      position: { x: 10, y: 20 },
      data: { title: 'A', collapsed: false },
    } as CanvasDoc['nodes'][number],
  ],
  edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
  removedPanels: ['old-panel'],
  removedEdges: ['old-edge'],
  comments: [
    {
      id: 'c1',
      authorId: 'u1',
      authorName: 'Ada',
      text: 'hi',
      x: 1,
      y: 2,
      at: 1,
      resolved: false,
      replies: [],
    },
  ],
});

describe('yjsCanvasDoc', () => {
  it('skips a node whose fields only arrive through a peer-written __proto__ key', () => {
    const doc = new Y.Doc();
    const entry = new Y.Map<unknown>();
    bindYjsCanvasMaps(doc).nodes.set('n1', entry as never);
    entry.set('__proto__', { id: 'n1', position: { x: 0, y: 0 }, data: {} });
    expect(readYjsCanvasDoc(doc).nodes).toEqual([]);
  });

  it('round-trips a CanvasDoc through Yjs maps', () => {
    const doc = new Y.Doc();
    const snapshot = sampleDoc();
    seedYjsCanvasDoc(doc, snapshot);
    expect(readYjsCanvasDoc(doc)).toEqual(snapshot);
  });

  it('does not wipe a non-empty remote doc when seeding an empty snapshot', () => {
    const doc = new Y.Doc();
    seedYjsCanvasDoc(doc, sampleDoc());
    seedYjsCanvasDoc(doc, {
      v: 1,
      rev: 0,
      nodes: [],
      edges: [],
      removedPanels: [],
      removedEdges: [],
      comments: [],
    });
    expect(readYjsCanvasDoc(doc).nodes.map((n) => n.id)).toEqual(['n1']);
  });

  it('replace:true clears even when seeding empty over non-empty', () => {
    const doc = new Y.Doc();
    seedYjsCanvasDoc(doc, sampleDoc());
    seedYjsCanvasDoc(
      doc,
      {
        v: 1,
        rev: 0,
        nodes: [],
        edges: [],
        removedPanels: [],
        removedEdges: [],
        comments: [],
      },
      { replace: true },
    );
    expect(readYjsCanvasDoc(doc).nodes).toEqual([]);
  });

  it('releases subdocuments for panels removed by a replacement snapshot', () => {
    const doc = new Y.Doc();
    seedYjsCanvasDoc(doc, sampleDoc());
    bindSubdocRoot(doc).set('n1', new Y.Map());

    seedYjsCanvasDoc(
      doc,
      { ...sampleDoc(), nodes: [], edges: [], comments: [] },
      { replace: true },
    );
    expect(bindSubdocRoot(doc).has('n1')).toBe(false);
  });

  it('drops deleted panel text from the encoded Yjs state', () => {
    const doc = new Y.Doc();
    seedYjsCanvasDoc(doc, sampleDoc());
    writeNotesSubdoc(doc, 'n1', { text: 'x'.repeat(200_000) }, 1);
    const before = Y.encodeStateAsUpdate(doc).byteLength;

    seedYjsCanvasDoc(
      doc,
      { ...sampleDoc(), nodes: [], edges: [], comments: [] },
      { replace: true },
    );
    expect(Y.encodeStateAsUpdate(doc).byteLength).toBeLessThan(before / 4);
  });

  it('encodes and restores binary CRDT state', () => {
    const a = new Y.Doc();
    seedYjsCanvasDoc(a, sampleDoc());
    const encoded = encodeYjsCanvasState(a);

    const b = new Y.Doc();
    applyYjsCanvasState(b, encoded);
    expect(readYjsCanvasDoc(b)).toEqual(readYjsCanvasDoc(a));
  });
});

describe('yjsCanvasBinding', () => {
  it('writes and observes graph updates', () => {
    const doc = new Y.Doc();
    const seen: string[] = [];
    const stop = observeCanvasGraph(doc, (g) => seen.push(g.nodes.map((n) => n.id).join(',')));

    writeCanvasGraph(doc, {
      nodes: [{ id: 'n1', type: 'panel', position: { x: 0, y: 0 }, data: { title: 'x' } } as never],
      edges: [],
    });
    writeCanvasGraph(doc, {
      nodes: [
        { id: 'n1', type: 'panel', position: { x: 0, y: 0 }, data: { title: 'x' } } as never,
        { id: 'n2', type: 'panel', position: { x: 1, y: 1 }, data: { title: 'y' } } as never,
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    });
    stop();

    expect(seen[seen.length - 1]).toBe('n1,n2');
    expect(readCanvasGraph(doc).edges).toHaveLength(1);
  });

  it('writeCanvasComments updates comments without clearing graph nodes', () => {
    const doc = new Y.Doc();
    writeCanvasDoc(doc, {
      nodes: [{ id: 'n1', type: 'panel', position: { x: 0, y: 0 }, data: { title: 'x' } } as never],
      edges: [],
      comments: [],
    });
    writeCanvasComments(doc, [
      {
        id: 'c1',
        authorId: 'u1',
        authorName: 'Ada',
        text: 'pin',
        x: 3,
        y: 4,
        at: 1,
        resolved: false,
        replies: [],
      },
    ]);
    const live = readYjsCanvasDoc(doc);
    expect(live.nodes.map((n) => n.id)).toEqual(['n1']);
    expect(live.comments.map((c) => c.id)).toEqual(['c1']);
  });
});
