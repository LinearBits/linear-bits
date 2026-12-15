/**
 * Pure spatial layout for the games hub canvas. Games are grouped into
 * category "islands" laid out on one map; every island gets a floating label
 * node above its card grid. All coordinates are xyflow flow-space units.
 */
import type { GameCategory, GameDef } from '../types';

export const HUB_CARD_W = 224;
export const HUB_CARD_H = 188;
export const HUB_LABEL_H = 44;

const CARD_GAP_X = 26;
const CARD_GAP_Y = 30;
const CLUSTER_GAP_X = 84;
const CLUSTER_GAP_Y = 140;
const CLUSTER_STAGGER_Y = 0;
// All three islands sit in one wide row so the map fills a widescreen desktop
// instead of framing a squarish blob with side gaps.
const CLUSTERS_PER_ROW = 3;

/** Island render order — stable regardless of registry order. */
const CATEGORY_ORDER: GameCategory[] = ['couple', 'party', 'board'];

interface HubGameNodeSpec {
  id: string;
  type: 'hubGame';
  position: { x: number; y: number };
  gameId: string;
}

interface HubIslandNodeSpec {
  id: string;
  type: 'hubIsland';
  position: { x: number; y: number };
  category: GameCategory;
  width: number;
}

export interface HubLayout {
  games: HubGameNodeSpec[];
  islands: HubIslandNodeSpec[];
  /** Bounding box of everything, for translateExtent clamping. */
  bounds: { x: number; y: number; width: number; height: number };
}

export function hubCategory(game: GameDef): GameCategory {
  return game.category ?? 'party';
}

function clusterCols(count: number): number {
  return count <= 4 ? 2 : 3;
}

function clusterSize(count: number): { width: number; height: number } {
  const cols = clusterCols(count);
  const rows = Math.ceil(count / cols);
  return {
    width: cols * HUB_CARD_W + (cols - 1) * CARD_GAP_X,
    height: rows * HUB_CARD_H + (rows - 1) * CARD_GAP_Y,
  };
}

/** Deterministic map layout: two islands per row, gently staggered. */
export function buildHubLayout(games: GameDef[]): HubLayout {
  const byCategory = new Map<GameCategory, GameDef[]>();
  for (const game of games) {
    const cat = hubCategory(game);
    const list = byCategory.get(cat) ?? [];
    list.push(game);
    byCategory.set(cat, list);
  }

  const clusters = CATEGORY_ORDER.filter((cat) => (byCategory.get(cat)?.length ?? 0) > 0).map(
    (cat) => ({ cat, games: byCategory.get(cat)!, size: clusterSize(byCategory.get(cat)!.length) }),
  );

  const gameNodes: HubGameNodeSpec[] = [];
  const islandNodes: HubIslandNodeSpec[] = [];

  let rowY = 0;
  for (let rowStart = 0; rowStart < clusters.length; rowStart += CLUSTERS_PER_ROW) {
    const row = clusters.slice(rowStart, rowStart + CLUSTERS_PER_ROW);
    let x = 0;
    let rowHeight = 0;
    row.forEach((cluster, col) => {
      const y = rowY + col * CLUSTER_STAGGER_Y;
      islandNodes.push({
        id: `island-${cluster.cat}`,
        type: 'hubIsland',
        position: { x, y },
        category: cluster.cat,
        width: cluster.size.width,
      });
      const cols = clusterCols(cluster.games.length);
      cluster.games.forEach((game, i) => {
        const cx = x + (i % cols) * (HUB_CARD_W + CARD_GAP_X);
        const cy = y + HUB_LABEL_H + Math.floor(i / cols) * (HUB_CARD_H + CARD_GAP_Y);
        gameNodes.push({
          id: game.id,
          type: 'hubGame',
          position: { x: cx, y: cy },
          gameId: game.id,
        });
      });
      rowHeight = Math.max(rowHeight, cluster.size.height + HUB_LABEL_H + col * CLUSTER_STAGGER_Y);
      x += cluster.size.width + CLUSTER_GAP_X;
    });
    rowY += rowHeight + CLUSTER_GAP_Y;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of gameNodes) {
    minX = Math.min(minX, n.position.x);
    minY = Math.min(minY, n.position.y - HUB_LABEL_H);
    maxX = Math.max(maxX, n.position.x + HUB_CARD_W);
    maxY = Math.max(maxY, n.position.y + HUB_CARD_H);
  }
  if (gameNodes.length === 0) {
    minX = minY = 0;
    maxX = maxY = 1;
  }

  return {
    games: gameNodes,
    islands: islandNodes,
    bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
  };
}
