import { isRecord } from '@/lib/utils/isRecord';

/**
 * Which Animation cards a Memory Scene card's loci drive.
 *
 * The scene card broadcasts every locus step on `window`, and every following
 * Animation card used to replay it — so two scene/animation pairs on one board
 * drove each other's players. A scene now names its own cards, by the strongest
 * link the board has:
 *
 *   1. Animation cards wired to the scene card by an edge (either direction).
 *   2. Otherwise Animation cards showing the scene's problem: the scene's own
 *      `problemId`/`itemId`/`sceneId`, or a Problem card wired to the scene.
 *   3. Otherwise every Animation card no other scene links to by (1) or (2), so
 *      a board with one unlinked scene keeps driving its animation as before.
 */

export const SCENE_LOCUS_SCRUB_EVENT = 'linear:scene-locus-scrub';

export interface SceneLocusScrubDetail {
  sceneId?: string;
  locusIndex?: number;
  totalLoci?: number;
  /** The scene card's node id. */
  sourceId?: string;
  /**
   * Animation card node ids this step drives. Absent (or not an array) when the
   * scene could not read its board: every following card replays it, as before.
   */
  targetIds?: readonly string[];
}

/** The animation every card opens on before a pick. */
export const DEFAULT_ANIMATION_ID = 'prep-arrays-two-sum';

/**
 * Cards saved before the menu pointed at registered plugins kept ids that load
 * nothing; read them as the animation the menu now offers in their place.
 */
const LEGACY_ANIMATION_IDS: Readonly<Record<string, string>> = {
  'two-sum': 'prep-arrays-two-sum',
  'valid-parentheses': 'prep-stacks-queues-validate-parentheses',
  'merge-two-sorted-lists': 'prep-linked-lists-merge-two-sorted-lists',
  'best-time-to-buy-and-sell-stock': 'prep-arrays-max-profit-selling-stocks',
  'maximum-subarray': 'max-subarray-sum-k',
  'invert-binary-tree': 'prep-trees-is-symmetric',
};

export function canonicalAnimationId(id: string): string {
  return LEGACY_ANIMATION_IDS[id] ?? id;
}

/** The scene id a scene card opens on before a pick. */
const DEFAULT_SCENE_ID = 'two-pointers';

interface LinkNode {
  id: string;
  data?: unknown;
}

interface LinkEdge {
  source: string;
  target: string;
}

function nodeData(node: LinkNode | undefined): Record<string, unknown> {
  return node && isRecord(node.data) ? node.data : {};
}

function kindOf(node: LinkNode | undefined): unknown {
  return nodeData(node).kind;
}

function stringField(data: Record<string, unknown>, key: string): string | undefined {
  const value = data[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function animationIdOf(node: LinkNode): string {
  return canonicalAnimationId(stringField(nodeData(node), 'problemId') ?? DEFAULT_ANIMATION_ID);
}

/**
 * Animation cards a scene links to by an edge, else by its problem — or none.
 * Never the fallback: this is also what marks a card as another scene's own.
 */
function linkedAnimations(
  scene: LinkNode,
  byId: ReadonlyMap<string, LinkNode>,
  edges: readonly LinkEdge[],
  animations: readonly LinkNode[],
): string[] {
  const neighbours = new Set<string>();
  for (const edge of edges) {
    if (edge.source === scene.id) neighbours.add(edge.target);
    else if (edge.target === scene.id) neighbours.add(edge.source);
  }
  const wired = animations.filter((node) => neighbours.has(node.id)).map((node) => node.id);
  if (wired.length) return wired;

  const data = nodeData(scene);
  const problemIds = new Set<string>();
  for (const raw of [
    stringField(data, 'problemId'),
    stringField(data, 'itemId'),
    stringField(data, 'sceneId') ?? DEFAULT_SCENE_ID,
  ]) {
    if (raw) problemIds.add(canonicalAnimationId(raw));
  }
  for (const id of neighbours) {
    const neighbour = byId.get(id);
    if (kindOf(neighbour) !== 'problem-card') continue;
    const problemId = stringField(nodeData(neighbour), 'problemId');
    if (problemId) problemIds.add(canonicalAnimationId(problemId));
  }
  return animations.filter((node) => problemIds.has(animationIdOf(node))).map((node) => node.id);
}

/**
 * The Animation card node ids a scene card's locus step drives, or null when the
 * scene is not on the board it was handed (every following card then replays it).
 */
export function sceneScrubTargets(
  sceneNodeId: string,
  nodes: readonly LinkNode[],
  edges: readonly LinkEdge[],
): string[] | null {
  const byId = new Map(nodes.map((node) => [node.id, node] as const));
  const scene = byId.get(sceneNodeId);
  if (!scene) return null;
  const animations = nodes.filter((node) => kindOf(node) === 'animation-card');
  const own = linkedAnimations(scene, byId, edges, animations);
  if (own.length) return own;

  const claimed = new Set<string>();
  for (const other of nodes) {
    if (other.id === sceneNodeId || kindOf(other) !== 'scene-card') continue;
    for (const id of linkedAnimations(other, byId, edges, animations)) claimed.add(id);
  }
  return animations.filter((node) => !claimed.has(node.id)).map((node) => node.id);
}
