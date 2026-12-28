import { createPanelByType } from '@/core/panelRegistry';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { layoutEstimate } from '@/core/nodeTokens';
import { canonicalChannelKind, channelColor } from '@/lib/canvas/consoleChannels';
import { dedupeConsoleChannelNodes } from '@/lib/canvas/channelNodeDedupe';

export { dedupeConsoleChannelNodes };

export interface InterviewBoardOptions {
  includeNotes?: boolean;
  includeProblem?: boolean;
  includeHostOps?: boolean;
  problemId?: string;
}

/**
 * Interview channels use the kind as the React Flow / Yjs map id. Unique
 * `createPanelByType` ids made every rejoin mint a parallel whiteboard/code/
 * review node; Yjs then CRDT-unioned them into the stacked "triple board" bug.
 */
function createInterviewChannelPanel(
  kind: string,
  position: { x: number; y: number },
): PanelFlowNode {
  const node = createPanelByType(kind, position) as PanelFlowNode;
  node.id = kind;
  node.width = layoutEstimate(kind).w;
  return node;
}

/**
 * Spawn the default interview board: whiteboard + optional notes + collab code
 * studio + optional problem. Positions are a non-overlapping fallback only —
 * nodes carry `interviewSeed` so CanvasStage retiles them to fill the real
 * viewport once it has measured (see tileCanvasNodes).
 */
export function buildInterviewBoardNodes(
  opts: InterviewBoardOptions | boolean = true,
): PanelFlowNode[] {
  const resolved: InterviewBoardOptions =
    typeof opts === 'boolean' ? { includeNotes: opts, includeProblem: opts } : opts;
  const includeHostOps = resolved.includeHostOps ?? typeof opts !== 'boolean';

  const whiteboard = createInterviewChannelPanel('whiteboard', { x: 0, y: 0 });
  const code = createInterviewChannelPanel('collab-code', { x: 0, y: 680 });
  const nodes: PanelFlowNode[] = [whiteboard, code];

  if (resolved.includeNotes) {
    nodes.splice(1, 0, createInterviewChannelPanel('notes', { x: 940, y: 0 }));
  }
  if (resolved.includeProblem) {
    nodes.push(createInterviewChannelPanel('workbench', { x: 1400, y: 0 }));
  }
  if (includeHostOps) {
    nodes.push(
      createInterviewChannelPanel('interview-evaluation', { x: 1400, y: 0 }),
      createInterviewChannelPanel('interview-session', { x: 1780, y: 0 }),
    );
  }
  for (const n of nodes) {
    const accent = channelColor(n.data?.kind);
    n.data = { ...n.data, interviewSeed: true, ...(accent ? { accent } : {}) };
  }
  return nodes;
}

export function buildStudyBoardNodes(): PanelFlowNode[] {
  return buildInterviewBoardNodes({
    includeNotes: true,
    includeProblem: false,
    includeHostOps: false,
  });
}

/**
 * Seed the SETUP board — the prep form as canvas cards, in the canonical
 * reading order (drives DOM tab order too), plus the Session node whose
 * pre-live body is the launch panel. Nodes carry `interviewSeed` so
 * CanvasStage retiles them to the measured viewport, exactly like the live
 * board seed.
 */
export function buildPrepBoardNodes(): PanelFlowNode[] {
  // Three cards: Setup (brief + loop), Plan (run of show + questions), and the
  // Session channel whose pre-live body is Launch (readiness + room access).
  const kinds = ['prep-brief', 'prep-agenda', 'interview-session'];
  return kinds.map((kind, index) => {
    const node = createInterviewChannelPanel(kind, {
      x: (index % 3) * 460,
      y: Math.floor(index / 3) * 420,
    });
    const accent = channelColor(kind);
    node.data = {
      ...node.data,
      interviewSeed: true,
      ...(accent ? { accent } : {}),
    };
    return node;
  });
}

/**
 * Merge interview layout nodes into an existing node set: only add panel kinds
 * that aren't already present, preserving existing user layout.
 */
export function mergeInterviewNodes(
  existing: PanelFlowNode[],
  incoming: PanelFlowNode[],
): PanelFlowNode[] {
  // Fold legacy granular kinds onto their canonical channel so a board that
  // still carries e.g. interview-room / interview-resume / interview-coverage
  // doesn't get a duplicate session/evaluation node merged in. Use the single
  // alias table (consoleChannels) rather than re-implementing it here.
  const existingKinds = new Set(existing.map((n) => canonicalChannelKind(n.data?.kind)));
  const toAdd = incoming.filter((n) => !existingKinds.has(canonicalChannelKind(n.data?.kind)));
  return dedupeConsoleChannelNodes([...existing, ...toAdd]);
}
