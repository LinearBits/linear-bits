import { catalogAssetUrl } from '@linearbits/shared/assets/catalog';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { platformFetchResult } from '@/platform/api/platformClient';
import type { MemoryRoomSceneSpec } from './decoder/types';

export {
  DEPTH_SCENE_TITLE,
  type DepthRoomCard,
  type DepthRoomLookup,
  type DepthSceneOverlay,
} from './depthRoomTypes';
import {
  DEPTH_SCENE_TITLE,
  type DepthRoomCard,
  type DepthRoomLookup,
  type DepthSceneOverlay,
} from './depthRoomTypes';

export function depthSceneOf(room: ProblemMemoryRoom | null | undefined): DepthSceneOverlay | null {
  return (room as Partial<DepthRoomCard> | null | undefined)?.depthScene ?? null;
}

export function withDepthScene(
  scene: MemoryRoomSceneSpec,
  overlay: DepthSceneOverlay,
  fallbackTitle = '',
): MemoryRoomSceneSpec {
  const filled = fillTitle(overlay, scene.title || fallbackTitle) as DepthSceneOverlay;
  return { ...scene, ...filled } as MemoryRoomSceneSpec;
}

function fillTitle(value: unknown, title: string): unknown {
  if (typeof value === 'string') return value.replaceAll(DEPTH_SCENE_TITLE, title);
  if (Array.isArray(value)) return value.map((entry) => fillTitle(entry, title));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, fillTitle(v, title)]));
  return value;
}

/**
 * The depth rooms an item opens. They carry Pro specs, so a production build
 * reads them from the entitlement-checked `GET /api/learn/depth-rooms/{itemId}`
 * and never bundles them; a local authoring build reads the authoring modules,
 * drafts included. null when the item has no depth room or the viewer may not
 * open them; any other failure throws, so an outage never reads as "no room".
 */
export async function loadDepthRooms(itemId: string): Promise<DepthRoomLookup | null> {
  if (import.meta.env.DEV) {
    const { depthRoomLookup } = await import('./localDepthRoomLookup');
    return depthRoomLookup(itemId);
  }
  const result = await platformFetchResult<DepthRoomLookup>(
    `/api/learn/depth-rooms/${encodeURIComponent(itemId)}`,
  );
  if (!result.ok && ![401, 402, 403, 404].includes(result.status)) {
    throw new Error('depth rooms unavailable');
  }
  if (!result.ok || !result.data) return null;
  const { primary, second, solutions } = result.data;
  return { primary: withCatalogUrl(primary), second: withCatalogUrl(second), solutions };
}

// The served rooms leave the painting URL out: the catalog base URL is deployment config.
function withCatalogUrl(card: DepthRoomCard | null): DepthRoomCard | null {
  return card ? { ...card, imageUrl: catalogAssetUrl(card.imageLogicalPath) ?? '' } : null;
}
