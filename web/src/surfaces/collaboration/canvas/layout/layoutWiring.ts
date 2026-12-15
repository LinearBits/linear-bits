import type { Edge, XYPosition } from '@xyflow/react';
import type { CanvasMode, ProblemPlugin } from '../../../../core';
import { panelTitle } from '../../../../core/panelRegistry';
import { initialBuildModeFor, resolvePanelKind } from '../../../../core/panelAliases';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { EdgePathType } from '@/lib/canvas/layoutPrefs';
import { sizeOf } from '../tokens';
import { defaultNodeIds, isSideTab, modeNodeIds, tabInMode } from './layoutPresets';

/** Shared input port on the visualizer — problem wires here. */
export const VIZ_INPUT_HANDLE = 'viz-in';

export function kindTitle(plugin: ProblemPlugin<any, any>, id: string): string {
  const kind = resolvePanelKind(id) || id;
  return panelTitle(kind, plugin.tabs?.find((t) => t.id === id || t.id === kind)?.label);
}

function makeNode(id: string, title: string, position: XYPosition): PanelFlowNode {
  const kind = resolvePanelKind(id) || id;
  const buildMode = initialBuildModeFor(id);
  const { w } = sizeOf(kind);
  // Keep the requested node id (e.g. `reassemble` / `recall`) so spawn/focus
  // can address Structure vs Recall as distinct nodes; canonicalize data.kind.
  return {
    id,
    type: 'panel',
    position,
    width: w,
    data: {
      kind,
      title,
      ...(buildMode ? { initialBuildMode: buildMode } : {}),
    },
  };
}

/** Side-dock tabs that belong to the given canvas mode (Cases→visualize, Simulate→learn). */
export function sidePanelTabs(plugin: ProblemPlugin<any, any>, mode: CanvasMode) {
  return (plugin.tabs ?? []).filter((t) => isSideTab(t) && tabInMode(t, mode));
}

export function buildNodes(plugin: ProblemPlugin<any, any>, mode: CanvasMode): PanelFlowNode[] {
  return defaultNodeIds(plugin, mode).map((id) =>
    makeNode(id, kindTitle(plugin, id), { x: 0, y: 0 }),
  );
}

/** A single node for a kind at a drop position (drag-to-add). */
export function nodeForKind(
  plugin: ProblemPlugin<any, any>,
  id: string,
  position: XYPosition,
): PanelFlowNode {
  return makeNode(id, kindTitle(plugin, id), position);
}

const SHELL_WIRES: Record<CanvasMode, [string, string, string?][]> = {
  play: [],
  visualize: [],
  learn: [['mastery', 'code']],
};

function pluginWires(
  plugin: ProblemPlugin<any, any>,
  mode: CanvasMode,
): [string, string, string?][] {
  if (mode === 'learn') return plugin.wires?.learn ?? plugin.wires?.practice ?? [];
  if (mode === 'play') return plugin.wires?.visualize ?? [];
  return plugin.wires?.[mode] ?? [];
}

function allWires(plugin: ProblemPlugin<any, any>, mode: CanvasMode): [string, string, string?][] {
  return [...SHELL_WIRES[mode], ...pluginWires(plugin, mode)];
}

function rawEdge(a: string, b: string, label?: string): Edge {
  const id = `${a}->${b}`;
  const targetHandle = b === 'viz' && a === 'problem' ? VIZ_INPUT_HANDLE : undefined;
  const data: Record<string, unknown> = { pathType: 'bezier' as EdgePathType };
  if (label) data.label = label;
  return {
    id,
    source: a,
    target: b,
    type: 'removable',
    ...(targetHandle ? { targetHandle } : {}),
    data,
  };
}

export function buildEdges(plugin: ProblemPlugin<any, any>, mode: CanvasMode): Edge[] {
  const ids = new Set(modeNodeIds(plugin, mode));
  return allWires(plugin, mode)
    .filter(([a, b]) => ids.has(a) && ids.has(b))
    .map(([a, b, label]) => rawEdge(a, b, label));
}

/** Next panel in a mode's wire chain after `fromId`, if any. */
export function nextPracticePanel(
  plugin: ProblemPlugin<any, any>,
  mode: CanvasMode,
  fromId: string,
): string | null {
  const edge = allWires(plugin, mode).find(([a]) => a === fromId);
  return edge ? edge[1] : null;
}

/** Edges touching `id` whose other endpoint is present (used when re-adding a dropped node). */
export function edgesForKind(
  plugin: ProblemPlugin<any, any>,
  mode: CanvasMode,
  id: string,
  present: Set<string>,
): Edge[] {
  return allWires(plugin, mode)
    .filter(([a, b]) => (a === id || b === id) && present.has(a) && present.has(b))
    .map(([a, b, label]) => rawEdge(a, b, label));
}
