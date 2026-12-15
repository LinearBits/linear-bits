import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from './panelFlowTypes';

/** A pinned, threaded comment anchored to a point in flow coordinates. */
export interface CanvasCommentReply {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  at: number;
}

export interface CanvasComment {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  /** Anchor in ReactFlow coordinates so the pin tracks pan/zoom. */
  x: number;
  y: number;
  at: number;
  resolved: boolean;
  replies: CanvasCommentReply[];
}

/**
 * The shared canvas document. This is exactly what the host publishes into the
 * room's `state`; it is a superset of the app's ProjectState graph plus the
 * collaboration-only `comments` layer.
 */
export interface CanvasDoc {
  v: 1;
  /** Monotonic revision the host bumps on every authoritative publish. */
  rev: number;
  nodes: PanelFlowNode[];
  edges: Edge[];
  removedPanels: string[];
  removedEdges: string[];
  comments: CanvasComment[];
}

/** Runtime guard for an inbound `state` payload. */
export function isCanvasDoc(value: unknown): value is CanvasDoc {
  const d = value as Partial<CanvasDoc> | null;
  return (
    !!d &&
    d.v === 1 &&
    Array.isArray(d.nodes) &&
    Array.isArray(d.edges) &&
    Array.isArray(d.comments)
  );
}
