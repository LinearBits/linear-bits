import { describe, it, expect } from 'vitest';
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { CanvasComment, EditOp } from './collabProtocol';
import { isCommentEditOp } from './collabProtocol';
import {
  applyEditToComments,
  applyEditToEdges,
  applyEditToNodes,
  commentsSignature,
  docSignature,
  guestCommentOpAllowed,
  mergeRemoteNodes,
} from './canvasDoc';

const node = (
  id: string,
  x: number,
  y: number,
  extra: Partial<PanelFlowNode> = {},
): PanelFlowNode => ({
  id,
  type: 'panel',
  position: { x, y },
  data: { kind: id, title: id },
  ...extra,
});

const edge = (id: string, source: string, target: string): Edge => ({ id, source, target });

describe('docSignature', () => {
  it('ignores selection but reacts to position', () => {
    const a = [node('n1', 0, 0)];
    const b = [node('n1', 0, 0, { selected: true })];
    const c = [node('n1', 10, 0)];
    expect(docSignature(a, [], [])).toBe(docSignature(b, [], []));
    expect(docSignature(a, [], [])).not.toBe(docSignature(c, [], []));
  });

  it('is stable while a node is dragging (host holds publish until settle)', () => {
    const dragging1 = [node('n1', 5, 5, { dragging: true })];
    const dragging2 = [node('n1', 40, 80, { dragging: true })];
    expect(docSignature(dragging1, [], [])).toBe(docSignature(dragging2, [], []));
  });
});

describe('applyEditTo*', () => {
  it('applies node ops and cascades edge removal on node-remove', () => {
    let nodes = [node('n1', 0, 0)];
    nodes = applyEditToNodes({ __canvas: 'node-add', node: node('n2', 5, 5) }, nodes);
    expect(nodes).toHaveLength(2);
    nodes = applyEditToNodes({ __canvas: 'node-move', id: 'n2', x: 9, y: 9 }, nodes);
    expect(nodes.find((n) => n.id === 'n2')?.position).toEqual({ x: 9, y: 9 });

    const edges = applyEditToEdges({ __canvas: 'node-remove', id: 'n1' }, [edge('e1', 'n1', 'n2')]);
    expect(edges).toEqual([]);
  });

  it('is idempotent for comment-add', () => {
    const c: CanvasComment = {
      id: 'c1',
      authorId: 'a',
      authorName: 'A',
      text: 'hi',
      x: 0,
      y: 0,
      at: 0,
      resolved: false,
      replies: [],
    };
    const op: EditOp = { __canvas: 'comment-add', comment: c };
    const once = applyEditToComments(op, []);
    const twice = applyEditToComments(op, once);
    expect(twice).toHaveLength(1);
  });

  it('applies comment reply / resolve / remove ops', () => {
    const c: CanvasComment = {
      id: 'c1',
      authorId: 'a',
      authorName: 'A',
      text: 'hi',
      x: 0,
      y: 0,
      at: 0,
      resolved: false,
      replies: [],
    };
    let comments = applyEditToComments({ __canvas: 'comment-add', comment: c }, []);
    comments = applyEditToComments(
      {
        __canvas: 'comment-reply',
        id: 'c1',
        reply: { id: 'r1', authorId: 'b', authorName: 'B', text: 'yo', at: 1 },
      },
      comments,
    );
    expect(comments[0]?.replies).toHaveLength(1);
    comments = applyEditToComments(
      { __canvas: 'comment-resolve', id: 'c1', resolved: true },
      comments,
    );
    expect(comments[0]?.resolved).toBe(true);
    comments = applyEditToComments({ __canvas: 'comment-remove', id: 'c1' }, comments);
    expect(comments).toEqual([]);
  });
});

describe('isCommentEditOp', () => {
  it('narrows comment intents from other edit ops', () => {
    expect(isCommentEditOp({ __canvas: 'comment-add', comment: {} as CanvasComment })).toBe(true);
    expect(isCommentEditOp({ __canvas: 'comment-reply', id: 'c1', reply: {} as never })).toBe(true);
    expect(isCommentEditOp({ __canvas: 'comment-resolve', id: 'c1', resolved: true })).toBe(true);
    expect(isCommentEditOp({ __canvas: 'comment-remove', id: 'c1' })).toBe(true);
    expect(isCommentEditOp({ __canvas: 'node-add', node: node('n1', 0, 0) })).toBe(false);
    expect(isCommentEditOp({ __canvas: 'node-move', id: 'n1', x: 1, y: 1 })).toBe(false);
  });
});

describe('guestCommentOpAllowed', () => {
  const pin: CanvasComment = {
    id: 'c1',
    authorId: 'guest',
    authorName: 'G',
    text: 'hi',
    x: 0,
    y: 0,
    at: 0,
    resolved: false,
    replies: [],
  };
  const reply = { id: 'r1', authorId: 'guest', authorName: 'G', text: 'yo', at: 1 };

  it("folds a guest's own well-formed comment ops", () => {
    expect(guestCommentOpAllowed({ __canvas: 'comment-add', comment: pin }, 'guest', [])).toBe(
      true,
    );
    expect(
      guestCommentOpAllowed({ __canvas: 'comment-reply', id: 'c1', reply }, 'guest', [pin]),
    ).toBe(true);
    expect(
      guestCommentOpAllowed({ __canvas: 'comment-resolve', id: 'c1', resolved: true }, 'guest', [
        pin,
      ]),
    ).toBe(true);
    expect(guestCommentOpAllowed({ __canvas: 'comment-remove', id: 'c1' }, 'guest', [pin])).toBe(
      true,
    );
  });

  // Each of these used to throw in the host's render (or its state updater).
  it('refuses malformed frames', () => {
    const { replies: _replies, ...noReplies } = pin;
    const ops = [
      { __canvas: 'comment-add', comment: noReplies },
      { __canvas: 'comment-add' },
      { __canvas: 'comment-add', comment: { ...pin, replies: [{ id: 'r' }] } },
      { __canvas: 'comment-reply', id: 'c1' },
      { __canvas: 'comment-resolve', id: 'c1', resolved: 'yes' },
      { __canvas: 'comment-remove', id: 7 },
    ] as unknown as EditOp[];
    for (const op of ops) expect(guestCommentOpAllowed(op, 'guest', [pin])).toBe(false);
  });

  it("refuses writing as someone else or removing another person's pin", () => {
    const hostPin = { ...pin, authorId: 'host' };
    expect(guestCommentOpAllowed({ __canvas: 'comment-add', comment: hostPin }, 'guest', [])).toBe(
      false,
    );
    expect(
      guestCommentOpAllowed(
        { __canvas: 'comment-reply', id: 'c1', reply: { ...reply, authorId: 'host' } },
        'guest',
        [pin],
      ),
    ).toBe(false);
    expect(
      guestCommentOpAllowed({ __canvas: 'comment-remove', id: 'c1' }, 'guest', [hostPin]),
    ).toBe(false);
  });
});

describe('commentsSignature', () => {
  it('changes when replies or resolve state change', () => {
    const base: CanvasComment = {
      id: 'c1',
      authorId: 'a',
      authorName: 'A',
      text: 'hi',
      x: 0,
      y: 0,
      at: 0,
      resolved: false,
      replies: [],
    };
    const resolved = { ...base, resolved: true };
    const replied = {
      ...base,
      replies: [{ id: 'r1', authorId: 'b', authorName: 'B', text: 'yo', at: 1 }],
    };
    expect(commentsSignature([base])).not.toBe(commentsSignature([resolved]));
    expect(commentsSignature([base])).not.toBe(commentsSignature([replied]));
  });
});

describe('mergeRemoteNodes', () => {
  it('preserves local interior state and never yanks a dragging node', () => {
    const local = [
      node('n1', 0, 0, { data: { kind: 'n1', title: 'n1', runState: 'running' } }),
      node('n2', 0, 0, { position: { x: 3, y: 3 }, dragging: true }),
    ];
    const remote = [
      node('n1', 50, 50, { data: { kind: 'n1', title: 'n1', accent: '#0f0' } }),
      node('n2', 999, 999), // host thinks n2 is elsewhere
    ];
    const merged = mergeRemoteNodes(local, remote);
    const m1 = merged.find((n) => n.id === 'n1')!;
    expect(m1.position).toEqual({ x: 50, y: 50 }); // remote position wins
    expect(m1.data.accent).toBe('#0f0'); // remote appearance wins
    expect(m1.data.runState).toBe('running'); // local interior preserved

    const m2 = merged.find((n) => n.id === 'n2')!;
    expect(m2.position).toEqual({ x: 3, y: 3 }); // dragging node keeps local position
  });

  it("never adopts another viewer's selection or gesture flags", () => {
    // Docs written before the wire stripped them still carry the writer's flags.
    const remote = [
      node('fresh', 0, 0, { selected: true, resizing: true }),
      node('seen', 0, 0, { selected: true, dragging: true }),
    ];
    const [fresh, seen] = mergeRemoteNodes([node('seen', 0, 0)], remote);
    expect(fresh).not.toHaveProperty('selected');
    expect(fresh).not.toHaveProperty('resizing');
    expect(seen).not.toHaveProperty('selected');
    expect(seen).not.toHaveProperty('dragging');
  });

  it('leaves a node the local user is resizing under their pointer', () => {
    const local = [node('n1', 0, 0, { width: 320, resizing: true })];
    expect(mergeRemoteNodes(local, [node('n1', 0, 0, { width: 200 })])[0]).toBe(local[0]);
  });

  it('keeps the local identity when re-merging the same remote object', () => {
    const cache = new WeakMap<PanelFlowNode, PanelFlowNode>();
    const remote = [node('n1', 5, 5)];
    const local = [node('n1', 0, 0, { data: { kind: 'n1', title: 'n1', runState: 'running' } })];
    const first = mergeRemoteNodes(local, remote, cache);

    // An observe for some other entry: Y.Map hands back the same object for n1.
    expect(mergeRemoteNodes(first, remote, cache)[0]).toBe(first[0]);

    // A local change (selection) still re-merges, to an equal node.
    const selected = { ...first[0]!, selected: true };
    const afterSelect = mergeRemoteNodes([selected], remote, cache)[0]!;
    expect(afterSelect).toEqual(selected);
    // …and a fresh remote object (a real remote edit) always re-merges.
    const edited = mergeRemoteNodes(first, [node('n1', 9, 9)], cache)[0]!;
    expect(edited.position).toEqual({ x: 9, y: 9 });
    expect(edited.data.runState).toBe('running');
  });
});
