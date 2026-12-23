import type { Edge, Node } from '@xyflow/react';
import { countLabel } from '@/lib/utils/plural';
import { ListOrderedIcon, NetworkIcon, Tally4Icon, WaypointsIcon } from 'lucide-react';
import type { PuzzleJoint } from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import type { KahnStep, SortTieBreak } from './topologicalSortData';

export type SortPanelKind = 'dag' | 'ledger' | 'frontier' | 'order';

export type SurfaceMetrics = {
  compact: boolean;
  panelWidth: number;
};

export type SortPanelData = Record<string, unknown> & {
  kind: SortPanelKind;
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  insight: string;
  width: number;
  height: number;
  compact: boolean;
  frame: KahnStep;
  tieBreak: SortTieBreak;
  cycleEnabled: boolean;
  snapped: boolean;
};

export type SortPanelNode = Node<SortPanelData, 'sort-panel'>;

type SortLinkData = Record<string, unknown> & {
  active: boolean;
  feedback?: boolean;
  snapped: boolean;
};

export type SortLinkEdge = Edge<SortLinkData, 'sort-link'>;

export const PANEL_COPY: Record<
  SortPanelKind,
  Pick<SortPanelData, 'index' | 'eyebrow' | 'title' | 'description' | 'insight'>
> = {
  dag: {
    index: '01',
    eyebrow: 'Dependency canvas',
    title: 'The directed acyclic graph',
    description:
      'Each arrow means “must happen before.” Kahn’s algorithm never guesses: it only removes a node whose remaining in-degree is zero.',
    insight:
      'Direction encodes the constraint. A → C means A must appear before C in every answer.',
  },
  ledger: {
    index: '02',
    eyebrow: 'Prerequisite ledger',
    title: 'Count every in-degree',
    description:
      'In-degree is the number of unfinished prerequisites pointing into a node. Removing an edge decrements exactly one counter.',
    insight: 'A counter reaching zero is a proof that the node is safe to schedule next.',
  },
  frontier: {
    index: '03',
    eyebrow: 'Zero-degree frontier',
    title: 'Choose from the ready queue',
    description:
      'Every node in this queue has zero remaining incoming edges. Tie-breaking changes which valid answer we discover, not whether it is valid.',
    insight:
      'A queue with several choices means the DAG has more than one valid topological order.',
  },
  order: {
    index: '04',
    eyebrow: 'Certified output',
    title: 'Emit the topological order',
    description:
      'Append one ready node, remove its outgoing edges, and repeat. A complete order places every source before every target.',
    insight:
      'If nodes remain but the ready queue is empty, those nodes are blocked by a directed cycle.',
  },
};

export const PANEL_ICONS = {
  dag: NetworkIcon,
  ledger: Tally4Icon,
  frontier: WaypointsIcon,
  order: ListOrderedIcon,
} satisfies Record<SortPanelKind, typeof NetworkIcon>;

export const NODE_WIDTH = 112;
export const NODE_HEIGHT = 64;
export const MINI_PIECE = 'M -6 -5 h 8 v 3 a 2.5 2.5 0 1 1 0 4 v 3 h -8 z';

export function readSurfaceMetrics(): SurfaceMetrics {
  if (typeof window === 'undefined') return { compact: false, panelWidth: 720 };
  return window.innerWidth < 720
    ? { compact: true, panelWidth: Math.max(326, window.innerWidth - 30) }
    : { compact: false, panelWidth: 720 };
}

export function panelJoints(kind: SortPanelKind, compact: boolean, width: number, height: number) {
  if (compact) {
    const joints: PuzzleJoint[] = [];
    if (kind !== 'dag') joints.push({ kind: 'socket', side: 'top', offset: width / 2 });
    if (kind !== 'order') joints.push({ kind: 'tab', side: 'bottom', offset: width / 2 });
    return joints;
  }
  const map: Record<SortPanelKind, PuzzleJoint[]> = {
    dag: [
      { kind: 'tab', side: 'right', offset: height / 2 },
      { kind: 'socket', side: 'bottom', offset: width / 2 },
    ],
    ledger: [
      { kind: 'socket', side: 'left', offset: height / 2 },
      { kind: 'tab', side: 'bottom', offset: width / 2 },
    ],
    frontier: [
      { kind: 'socket', side: 'top', offset: width / 2 },
      { kind: 'tab', side: 'left', offset: height / 2 },
    ],
    order: [
      { kind: 'socket', side: 'right', offset: height / 2 },
      { kind: 'tab', side: 'top', offset: width / 2 },
    ],
  };
  return map[kind];
}

export function getStepNarrative(frame: KahnStep) {
  if (frame.status === 'cycle') {
    return `The queue is empty, but ${countLabel(frame.blockedIds.length, 'node')} ${frame.blockedIds.length === 1 ? 'remains' : 'remain'}. Follow the red loop to find the cycle.`;
  }
  if (frame.status === 'complete') {
    return 'Every node was emitted. All dependency arrows point forward in the finished order.';
  }
  if (!frame.selected) {
    if (frame.queueAfter.length === 1) {
      return `${frame.queueAfter[0]} has no prerequisites, so it is the only safe starting point.`;
    }
    return `${frame.queueAfter.join(' and ')} have no prerequisites, so both are safe starting points.`;
  }
  const unlocked = frame.updates.filter((update) => update.unlocked).map((update) => update.nodeId);
  if (unlocked.length > 0) {
    return `Emit ${frame.selected}, remove its outgoing arrows, and unlock ${unlocked.join(' and ')}.`;
  }
  return `Emit ${frame.selected}. Its arrows were removed, but no new counter reached zero yet.`;
}
