import type { Edge } from '@xyflow/react';
import type { CanvasMode, ProblemPlugin } from '../../../../core';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { EdgeOpts, LayoutVisualizeOptions } from '@/lib/canvas/layoutPrefs';
import {
  buildNodes,
  buildEdges,
  isProblemBoard,
  layoutVisualizeCanvas,
  layoutStudioCanvas,
  nodeForKind,
  styleEdges,
  type LayoutDir,
} from '../layout/layout';
import { layoutGraphAsync } from '../layout/layoutGraph';
import { restoreNodeWidth } from '../nodes/nodeSnapshot';
import {
  buildInterviewBoardNodes,
  buildPrepBoardNodes,
  buildStudyBoardNodes,
} from '@/core/interviewLayout';

import type { SavedNode } from '@/store/canvas-layout';

/** Persisted per-node position + width (see useCanvasLayoutPersistence `Saved`). */
type SavedNodeLayout = Record<string, SavedNode>;

export interface CanvasFrameInput {
  /** Node ids the user removed in this mode. */
  removed?: Set<string>;
  /** Edge ids the user removed in this mode. */
  removedEdges?: Set<string>;
  /** Restored positions/sizes from a previous session in this mode. */
  saved?: SavedNodeLayout;
  /** Seed the first problem-backed visualize canvas with useful panels. */
  seedProblemCanvas?: boolean;
  /** Seed the standalone canvas with the interview board layout (whiteboard + notes + collab code). */
  seedInterviewCanvas?: boolean;
  /** With seedInterviewCanvas: seed the SETUP board (prep cards + launch) instead of the live board. */
  seedInterviewPrep?: boolean;
  seedStudyBoard?: boolean;
  layoutOpts: LayoutVisualizeOptions;
  dir: LayoutDir;
  edgeOpts: EdgeOpts;
}

/**
 * Pure node+edge assembly for a canvas mode — respects removals, runs the
 * mode's layout (dagre for graph, stacked for learn), and restores
 * saved positions/widths. Visualize mode is freeform (no auto-layout).
 */
export function buildCanvasFrame(
  plugin: ProblemPlugin<any, any>,
  mode: CanvasMode,
  input: CanvasFrameInput,
): { nodes: PanelFlowNode[]; edges: Edge[] } {
  const {
    removed,
    removedEdges,
    saved,
    seedProblemCanvas,
    seedInterviewCanvas,
    seedInterviewPrep,
    seedStudyBoard,
    dir,
    edgeOpts,
  } = input;

  let nodes = buildNodes(plugin, mode);
  const hasSavedLayout = !!saved && Object.keys(saved).length > 0;
  const hasRemovedNodes = !!removed?.size;
  const canSeed = mode === 'visualize' && nodes.length === 0 && !hasSavedLayout && !hasRemovedNodes;
  const seededProblemCanvas = !!seedProblemCanvas && canSeed;
  // The interview board seeds whenever the canvas would otherwise boot empty:
  // seeded node ids are generated per session, so a stale saved layout or
  // removal set can never materialize nodes and must not block the board.
  const seededInterviewCanvas =
    !seededProblemCanvas && !!seedInterviewCanvas && mode === 'visualize' && nodes.length === 0;
  if (seededProblemCanvas) {
    nodes = ['problem', 'code'].map((id, index) =>
      nodeForKind(plugin, id, { x: index * 480, y: 0 }),
    );
  } else if (seededInterviewCanvas) {
    nodes = seedInterviewPrep
      ? buildPrepBoardNodes()
      : seedStudyBoard
        ? buildStudyBoardNodes()
        : buildInterviewBoardNodes({ includeNotes: true, includeProblem: false });
  }
  if (removed?.size && !seededInterviewCanvas) nodes = nodes.filter((n) => !removed.has(n.id));
  // Visualize defaults are empty, so a saved problem/viz/code layout has to
  // be turned into nodes here or the board boots blank after the workbench split.
  if (mode === 'visualize' && saved && !seededInterviewCanvas) {
    for (const [id, layout] of Object.entries(saved)) {
      if (removed?.has(id) || nodes.some((n) => n.id === id)) continue;
      nodes.push({ ...nodeForKind(plugin, layout.kind ?? id, layout.position), id });
    }
  }
  const present = new Set(nodes.map((n) => n.id));
  const rmEdges = removedEdges ?? new Set<string>();
  const raw = buildEdges(plugin, mode)
    .filter((e) => present.has(e.source) && present.has(e.target))
    .filter((e) => !rmEdges.has(e.id));

  const problemBoard =
    mode === 'visualize' && isProblemBoard(nodes) && !nodes.some((n) => saved?.[n.id]?.freeform);
  nodes =
    mode === 'visualize'
      ? seededProblemCanvas || problemBoard
        ? layoutVisualizeCanvas(nodes, input.layoutOpts)
        : nodes
      : layoutStudioCanvas(nodes, dir);

  const soloWorkbench =
    mode === 'visualize' &&
    nodes.length === 1 &&
    (nodes[0]?.data.kind === 'workbench' || nodes[0]?.id === 'workbench');

  // The docked problem dashboard (lone workbench or problem + code board)
  // owns its own box. A saved drag would leave cards floating in old margins.
  if (saved && !soloWorkbench && !problemBoard) {
    nodes = nodes.map((n) => {
      const s = saved[n.id];
      if (!s) return n;
      const kind = n.data.kind ?? n.id;
      const width =
        mode === 'visualize' && kind === 'workbench'
          ? n.width
          : restoreNodeWidth(kind, s.width, n.width);
      const height = s.height ?? n.height;
      const layoutSlots = s.layoutSlots?.length ? [...s.layoutSlots] : n.data.layoutSlots;
      const slotIndex = s.slotIndex ?? n.data.slotIndex;
      const parentId = s.parentId ?? n.parentId;
      const base =
        mode === 'learn'
          ? {
              ...n,
              position: n.position,
              width,
              height,
              ...(parentId ? { parentId, extent: 'parent' as const } : {}),
            }
          : {
              ...n,
              position: s.position,
              width,
              height,
              ...(parentId ? { parentId, extent: 'parent' as const } : {}),
            };
      return {
        ...base,
        data: {
          ...n.data,
          ...(layoutSlots?.some(Boolean) ? { layoutSlots } : {}),
          ...(slotIndex != null ? { slotIndex } : {}),
          ...(s.collapsed ? { collapsed: true } : {}),
          ...(s.locked ? { locked: true } : {}),
          ...(s.snapFill && !s.collapsed && height != null ? { snapFill: true } : {}),
          ...(s.freeform ? { freeform: true } : {}),
          ...(s.accent ? { accent: s.accent } : {}),
          ...(s.title ? { title: s.title, customTitle: true } : {}),
          ...(s.style ? { style: { ...n.data.style, ...s.style } } : {}),
        },
      } as PanelFlowNode;
    });
  } else if (saved && problemBoard) {
    // The docked board keeps its layout, but a renamed panel title still persists.
    nodes = nodes.map((n) => {
      const title = saved[n.id]?.title;
      if (!title) return n;
      return { ...n, data: { ...n.data, title, customTitle: true } } as PanelFlowNode;
    });
  }

  return { nodes, edges: styleEdges(raw, edgeOpts) };
}

/**
 * Tidy rebuilds the mode's own edges (a built edge the user deleted comes
 * back); the edges a user drew between panels still on the board, ids the mode
 * never builds, come through it as they were.
 */
function withDrawnEdges(
  built: readonly Edge[],
  raw: Edge[],
  current: readonly Edge[] | undefined,
  present: ReadonlySet<string>,
): Edge[] {
  if (!current?.length) return raw;
  const builtIds = new Set(built.map((e) => e.id));
  const drawn = current.filter(
    (e) => !builtIds.has(e.id) && present.has(e.source) && present.has(e.target),
  );
  return drawn.length ? [...raw, ...drawn] : raw;
}

export function organizeCurrentCanvasFrame(
  plugin: ProblemPlugin<any, any>,
  mode: CanvasMode,
  nodes: PanelFlowNode[],
  input: Pick<CanvasFrameInput, 'layoutOpts' | 'dir' | 'edgeOpts'>,
  /** The board's edges now: the ones a user drew are kept. */
  current?: readonly Edge[],
): { nodes: PanelFlowNode[]; edges: Edge[] } {
  const present = new Set(nodes.map((n) => n.id));
  const built = buildEdges(plugin, mode);
  const raw = built.filter((e) => present.has(e.source) && present.has(e.target));
  let kept: PanelFlowNode[] = nodes.map((n) => ({
    ...n,
    position: { x: 0, y: 0 },
    selected: false,
  }));
  kept =
    mode === 'visualize'
      ? layoutVisualizeCanvas(kept, input.layoutOpts)
      : layoutStudioCanvas(kept, input.dir);
  return {
    nodes: kept,
    edges: styleEdges(withDrawnEdges(built, raw, current, present), input.edgeOpts),
  };
}

/** Async organize — uses ELK when {@link layoutGraphAsync} selects it. */
export async function organizeCurrentCanvasFrameAsync(
  plugin: ProblemPlugin<any, any>,
  mode: CanvasMode,
  nodes: PanelFlowNode[],
  input: Pick<CanvasFrameInput, 'layoutOpts' | 'dir' | 'edgeOpts'>,
  /** The board's edges now: the ones a user drew are kept. */
  current?: readonly Edge[],
): Promise<{ nodes: PanelFlowNode[]; edges: Edge[] }> {
  const present = new Set(nodes.map((n) => n.id));
  const built = buildEdges(plugin, mode);
  const raw = built.filter((e) => present.has(e.source) && present.has(e.target));
  let kept: PanelFlowNode[] = nodes.map((n) => ({
    ...n,
    position: { x: 0, y: 0 },
    selected: false,
  }));
  if (mode === 'visualize') {
    kept = layoutVisualizeCanvas(kept, input.layoutOpts);
  } else if (mode === 'learn') {
    kept = layoutStudioCanvas(kept, input.dir);
  } else {
    kept = await layoutGraphAsync(kept, raw, input.dir);
  }
  return {
    nodes: kept,
    edges: styleEdges(withDrawnEdges(built, raw, current, present), input.edgeOpts),
  };
}
