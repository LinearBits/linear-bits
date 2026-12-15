import type { Edge, Node } from '@xyflow/react';
import type { CatalogLockVerdict } from '@/content/catalogLock';
import type { CurriculumRole, Difficulty, Item, ItemKind } from '@/content/types';

/** What a map card represents on a learning canvas. */
export type MapNodeVariant = 'course' | 'item' | 'lab';

export type MiniFlowAccent = 'blue' | 'violet' | 'mint' | 'amber' | 'pink';

/**
 * Display-only spec for the stateless preview flow embedded in a card.
 * Data only — no handlers, no stores — so a preview can never become a
 * live work surface (the abandoned pattern this framework replaces).
 */
export interface MiniFlowSpec {
  nodes: {
    id: string;
    label: string;
    meta?: string;
    accent: MiniFlowAccent;
    x: number;
    y: number;
  }[];
  edges: [string, string][];
}

/**
 * Learner-facing status painted on a card. `review-due` means completed or
 * mastered but FSRS retention has slipped — the ring pulses to invite a review.
 */
export type MapNodeStatus = 'locked' | 'available' | 'in-progress' | 'review-due' | 'mastered';

export interface MapCardData extends Record<string, unknown> {
  variant: MapNodeVariant;
  /** courseId for course cards, itemId for item cards, labId for lab cards. */
  refId: string;
  title: string;
  subtitle?: string;
  status: MapNodeStatus;
  /** Ring fill 0..1 — item proficiency or course completion share. */
  progress: number;
  /**
   * Whether the learner has finished this item, independent of retention.
   *
   * `status` cannot answer this: a completed-but-not-mastered item is painted
   * `in-progress`, the same as one merely attempted. The rail's progress bar
   * counted only mastered items while the board's section headers counted
   * completed ones, so one page showed two different numbers for the same work.
   */
  completed?: boolean;
  kind?: ItemKind;
  curriculumRole?: CurriculumRole;
  requiredForCompletion?: boolean;
  difficulty?: Difficulty;
  /** Problem tags, so the board can facet by topic without re-reading the catalog. */
  tags?: string[];
  /** Lucide icon name (courses/labs). */
  icon?: string;
  /** Short trailing fact, e.g. "8 problems · 2 lessons". */
  meta?: string;
  /** The single "Up next" beacon — at most one per canvas. */
  beacon?: boolean;
  /** Card for the item currently open in the studio. */
  active?: boolean;
  /** Titles of unmet prereqs, shown on locked cards. */
  blockedBy?: string[];
  /** Billing paywall lock (distinct from prereq lock) — the card cannot open. */
  paywallLocked?: boolean;
  unlock?: Item['unlock'];
  topicId?: string;
  /** Stateless embedded preview flow (lab cards on the experiments hub). */
  preview?: MiniFlowSpec;
  /** Catalog position, painted as a compact learning-step cue on course maps. */
  sequence?: {
    index: number;
    total: number;
  };
  /** Explorer filters preserve map geometry and softly de-emphasize non-matches. */
  muted?: boolean;
}

interface MapLabelData extends Record<string, unknown> {
  title: string;
  index: number;
  count: number;
  completed?: number;
  progress?: number;
  muted?: boolean;
}

export type MapCardFlowNode = Node<MapCardData, 'mapCard'>;
export type MapLabelFlowNode = Node<MapLabelData, 'mapLabel'>;
type MapFlowNode = MapCardFlowNode | MapLabelFlowNode;

export interface MapGraph {
  nodes: MapFlowNode[];
  edges: Edge[];
  /** Node id of the up-next beacon, if any. */
  beaconNodeId: string | null;
}

/** Signals the pure graph builders need — injected so builders stay store-free. */
export interface GraphInputs {
  isComplete: (itemId: string) => boolean;
  isMastered: (itemId: string) => boolean;
  attempted: (itemId: string) => boolean;
  reviewDue: (itemId: string) => boolean;
  /** Blended FSRS/accuracy proficiency 0..1 — the item card's ring fill. */
  proficiency: (itemId: string) => number;
  unlocked: (itemId: string) => boolean;
  /**
   * Incomplete prerequisites that actually gate `itemId`, from the same unlock
   * graph `unlocked` reads. Omitted falls back to the item's authored prereqs.
   */
  unmetPrereqs?: (itemId: string) => string[];
  /**
   * Shared paywall verdict (useCatalogItemVerdict). Painted `locked` bits alone
   * go stale: static catalogs carry none (guests got no sign-in affordance) and
   * a stale guest snapshot shows a signed-in viewer a dead badge.
   * A reason always fails closed, including legacy snapshots whose `locked`
   * bit was false.
   */
  lockVerdict: (itemId: string) => CatalogLockVerdict;
  activeItemId?: string | null;
  nextUpItemId?: string | null;
  /** Plan read still in flight or failed. The stored card name must not invent a price. */
  lockHold?: 'pending' | 'unconfirmed' | null;
}

export function mapNodeId(variant: MapNodeVariant, refId: string): string {
  return `map:${variant}:${refId}`;
}
