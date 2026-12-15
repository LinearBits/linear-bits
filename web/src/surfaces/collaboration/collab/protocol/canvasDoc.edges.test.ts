import { describe, expect, it } from 'vitest';
import { MarkerType, type Edge } from '@xyflow/react';
import * as Y from 'yjs';
import { readCanvasGraph, writeCanvasDoc } from '../yjs/yjsCanvasBinding';
import { isEditOp } from './collabProtocol';
import {
  docSignature,
  edgeIdFromSelection,
  mergeRemoteEdges,
  peerEdgeSelectionId,
  sharedEdge,
} from './canvasDoc';

const edge = (id: string, extra: Partial<Edge> = {}): Edge => ({
  id,
  source: 'a',
  target: 'b',
  data: { label: '·' },
  ...extra,
});

describe('edge wire format', () => {
  it('ships an edge without this viewer’s selection', () => {
    const plain = edge('e1');
    expect(sharedEdge(plain)).toBe(plain);
    expect(sharedEdge(edge('e1', { selected: true }))).not.toHaveProperty('selected');
  });

  it('never writes a selection into the shared doc', () => {
    const doc = new Y.Doc();
    writeCanvasDoc(doc, { nodes: [], edges: [edge('e1', { selected: true })], comments: [] });
    expect(readCanvasGraph(doc).edges[0]).not.toHaveProperty('selected');
  });

  it('keeps this viewer’s edge selection when the room’s edges land', () => {
    const local = [edge('e1', { selected: true }), edge('e2')];
    const remote = [edge('e1'), edge('e2', { selected: true }), edge('e3')];
    const merged = mergeRemoteEdges(local, remote);
    expect(merged.map((e) => !!e.selected)).toEqual([true, false, false]);
    expect(merged[1]).not.toHaveProperty('selected');
    expect(merged[2]).toBe(remote[2]);
  });

  it('redraws a wire an older client restyled from its board settings', () => {
    // Its toolbar says no arrows, but an older client re-added the board arrow.
    const stale = edge('e1', {
      data: { label: '·', arrow: 'none' },
      markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--edge)' },
    });
    const [redrawn] = mergeRemoteEdges([], [stale]);
    expect(redrawn).not.toHaveProperty('markerEnd');
    // Already drawn to its overrides: kept as is, so nothing re-renders.
    const remote = [redrawn!];
    expect(mergeRemoteEdges([], remote)).toBe(remote);
  });

  it('hands the remote array back when nothing needs merging', () => {
    const remote = [edge('e1'), edge('e2')];
    expect(mergeRemoteEdges([edge('e1')], remote)).toBe(remote);
  });
});

describe('docSignature edges', () => {
  it('publishes a restyle, a relabel and a port change, but not a selection', () => {
    const base = docSignature([], [edge('e1')], []);
    expect(
      docSignature([], [edge('e1', { data: { label: '·', stroke: 'var(--good)' } })], []),
    ).not.toBe(base);
    expect(docSignature([], [edge('e1', { data: { label: 'calls' } })], [])).not.toBe(base);
    expect(docSignature([], [edge('e1', { targetHandle: 'in-2' })], [])).not.toBe(base);
    expect(docSignature([], [edge('e1', { selected: true })], [])).toBe(base);
  });
});

describe('peer edge selection ids', () => {
  it('round-trips an edge id and leaves node ids alone', () => {
    expect(edgeIdFromSelection(peerEdgeSelectionId('e-7'))).toBe('e-7');
    expect(edgeIdFromSelection('panel-trace')).toBeNull();
  });

  it('treats the live wire as presence, never as a document edit', () => {
    expect(isEditOp({ __canvas: 'connect', wire: null } as never)).toBe(false);
  });
});
