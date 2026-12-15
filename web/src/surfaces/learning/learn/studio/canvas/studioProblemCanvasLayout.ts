import type { CoordinateExtent, Edge, Node } from '@xyflow/react';
import type { ProblemPlugin } from '@/core';
import { studioPanelHidesHeader } from './studioCanvasChrome';
import { isBentoLandscape, type BentoDir, type BentoRect } from './studioBento';
import { SPINE_ORDER, STUDIO_TABS, type StudioAvailability } from '@/lib/canvas/studioTabs';
import type { PanelFlowNode } from '@/surfaces/collaboration/canvas';
import type { PuzzleJoint } from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import type { PuzzleSeamEntry } from './studioPuzzleSeam';

const STAGE_KINDS = new Set<string>(SPINE_ORDER);

export { STAGE_KINDS };

export function puzzleEdgeFor(seam: PuzzleSeamEntry): Edge {
  return {
    id: `puzzle:${seam.id}`,
    source: seam.sourceId,
    target: seam.targetId,
    ...(seam.sourceHandle ? { sourceHandle: seam.sourceHandle } : {}),
    ...(seam.targetHandle ? { targetHandle: seam.targetHandle } : {}),
    type: 'puzzle',
    selectable: false,
    focusable: false,
    data: { accent: 'var(--edge)' },
  };
}

export function puzzleStackZ(nodeId: string, parted: boolean): number | undefined {
  const rank: Record<string, number> = {
    problem: 7,
    workspace: 6,
    notes: 5,
  };
  const base = rank[nodeId];
  if (base == null) return undefined;
  return parted ? Math.max(2, base - 1) : base;
}

export function nodeSeamParted(
  nodeId: string,
  seams: PuzzleSeamEntry[],
  partedIds: Set<string>,
): boolean {
  return seams.some(
    (seam) => partedIds.has(seam.id) && (seam.sourceId === nodeId || seam.targetId === nodeId),
  );
}

export function pluginAvailability(
  _plugin: ProblemPlugin<any, any>,
  serverSourceAvailable = false,
): StudioAvailability {
  return {
    hasSource: serverSourceAvailable,
    hasPieces: serverSourceAvailable,
  };
}

export function kindForTab(tab: (typeof STUDIO_TABS)[number]): string {
  if (tab.render === 'overview') return 'overview';
  return tab.kind ?? tab.id;
}

export function flowSize(el: HTMLDivElement | null): { width: number; height: number } {
  const rect = el?.getBoundingClientRect();
  return { width: rect?.width ?? 1280, height: rect?.height ?? 720 };
}

export function studioLayoutExtent(size: { width: number; height: number }): CoordinateExtent {
  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const padX = Math.max(160, Math.min(360, Math.round(width * 0.25)));
  const padY = Math.max(120, Math.min(280, Math.round(height * 0.25)));
  return [
    [-padX, -padY],
    [width + padX, height + padY],
  ];
}

export function flowAxis(size: { width: number; height: number }, dir: BentoDir): BentoDir {
  return dir === 'LR' && isBentoLandscape(size.width, size.height) ? 'LR' : 'TB';
}

export interface PanelNodeOpts {
  fitContent?: boolean;
  puzzlePorts?: boolean;
  puzzleSeam?: 'tab' | 'socket';
  puzzleSeamOffset?: number | undefined;
  puzzleJoints?: PuzzleJoint[];
  puzzleParted?: boolean;
  puzzleZ?: number;
}

export function panelNode(
  id: string,
  kind: string,
  rect: BentoRect,
  axis: BentoDir,
  layoutUnlocked: boolean,
  collapsed: boolean,
  title: string,
  opts: PanelNodeOpts = {},
): PanelFlowNode {
  const fitContent = !!opts.fitContent && !collapsed;
  const puzzleLinked = !!opts.puzzleSeam || !!(opts.puzzleJoints && opts.puzzleJoints.length > 0);
  const puzzleZ =
    opts.puzzleZ ?? (puzzleLinked ? puzzleStackZ(id, !!opts.puzzleParted) : undefined);
  return {
    id,
    type: 'panel',
    position: { x: rect.x, y: rect.y },
    width: rect.w,
    ...(fitContent ? {} : { height: rect.h }),
    draggable: layoutUnlocked && !collapsed,
    ...(puzzleZ != null ? { zIndex: puzzleZ } : {}),
    data: {
      kind,
      title,
      snapFill: !fitContent,
      ...(fitContent ? { fitMaxH: rect.h } : {}),
      ...(opts.puzzlePorts ? { puzzlePorts: true } : {}),
      ...(opts.puzzleSeam ? { puzzleSeam: opts.puzzleSeam } : {}),
      ...(opts.puzzleSeamOffset != null ? { puzzleSeamOffset: opts.puzzleSeamOffset } : {}),
      ...(opts.puzzleJoints && opts.puzzleJoints.length > 0
        ? { puzzleJoints: opts.puzzleJoints }
        : {}),
      ...(puzzleLinked ? { puzzleParted: !!opts.puzzleParted } : {}),
      collapsed,
      hideHeader: studioPanelHidesHeader(kind, collapsed),
      locked: !layoutUnlocked,
      flowAxis: axis,
      closable: id !== 'workspace' && id !== 'problem',
    },
  };
}

export interface ViewportScale {
  x: number;
  y: number;
}

export function mergeGeometry(
  fresh: Node[],
  previous: Node[],
  preserve: boolean,
  refreshWorkspaceSize = false,
  scale: ViewportScale | null = null,
): Node[] {
  if (!preserve) return fresh;
  const sx = scale?.x ?? 1;
  const sy = scale?.y ?? 1;
  const rescale = sx !== 1 || sy !== 1;
  const byId = new Map(previous.map((node) => [node.id, node]));
  return fresh.map((node) => {
    const old = byId.get(node.id);
    if (!old) return node;
    const merged: Node = {
      ...node,
      position: rescale
        ? { x: Math.round(old.position.x * sx), y: Math.round(old.position.y * sy) }
        : old.position,
    };
    const skipSize = refreshWorkspaceSize && node.id === 'workspace';
    if (!skipSize) {
      if (old.width !== undefined) merged.width = rescale ? Math.round(old.width * sx) : old.width;
      if (old.height !== undefined)
        merged.height = rescale ? Math.round(old.height * sy) : old.height;
    }
    if (old.selected !== undefined) merged.selected = old.selected;
    const prevParted = !!(old.data as { puzzleParted?: boolean } | undefined)?.puzzleParted;
    if (prevParted) {
      merged.data = { ...merged.data, puzzleParted: true };
    }
    return merged;
  });
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function sameFields(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  skip?: ReadonlySet<string>,
): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (skip?.has(key)) continue;
    if (!sameValue(a[key], b[key])) return false;
  }
  return true;
}

/** Fields React Flow measures onto a node; a relayout never sets them. */
const NODE_SHELL_SKIP: ReadonlySet<string> = new Set(['data', 'measured']);

/**
 * Keep the previous node — or at least its `data` object — wherever a relayout
 * rebuilt it unchanged, and the previous array when nothing changed. Each
 * container-resize frame rebuilt every node with fresh data, which re-rendered
 * every panel body.
 */
export function reuseStableNodes<T extends Node>(previous: T[], next: T[]): T[] {
  if (previous.length === 0) return next;
  const byId = new Map(previous.map((node) => [node.id, node]));
  let changed = next.length !== previous.length;
  const out = next.map((node, index) => {
    const old = byId.get(node.id);
    if (!old) {
      changed = true;
      return node;
    }
    const sameData =
      old.data === node.data ||
      sameFields(old.data as Record<string, unknown>, node.data as Record<string, unknown>);
    const candidate = sameData && old.data !== node.data ? { ...node, data: old.data } : node;
    if (
      sameData &&
      sameFields(
        old as unknown as Record<string, unknown>,
        candidate as unknown as Record<string, unknown>,
        NODE_SHELL_SKIP,
      )
    ) {
      if (previous[index] !== old) changed = true;
      return old;
    }
    changed = true;
    return candidate;
  });
  return changed ? out : previous;
}

/** Previous edge array when the next one is equal, so an unchanged seam set is not re-set. */
export function reuseStableEdges(previous: Edge[], next: Edge[]): Edge[] {
  if (previous.length !== next.length) return next;
  return next.every((edge, index) => sameValue(previous[index], edge)) ? previous : next;
}
