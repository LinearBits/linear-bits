/**
 * Pure SEO builders for `/learn/memory/worlds` and each walkable world stage
 * (`/learn/memory/worlds/:worldId`), shared by `MemoryHubPage` and
 * `build-seo-assets.mts` so cold HTML and hydrated metadata match.
 */
import type { Palace } from '@linearbits/rooms-3d/rooms';
import type { PalaceWorldCardMeta } from '@/lib/memory/memoryHubHosts';
import type { PageSeoOptions } from '@/lib/seo/pageSeoOptions';
import {
  breadcrumbNode,
  fitPageDescription,
  itemListNode,
  learningResourceNode,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';

export const MEMORY_WORLDS_HUB_PATH = '/learn/memory/worlds';

const MEMORY_WORLDS_DESCRIPTION =
  'Explore interactive 3D BigO City districts, 3D Rooms Studio worlds, and walkable 2D Memory Palaces.';

export function memoryWorldPath(worldId: string): string {
  return `${MEMORY_WORLDS_HUB_PATH}/${encodeURIComponent(worldId)}`;
}

export function memoryWorldDescription(palace: Pick<Palace, 'tagline' | 'description'>): string {
  const combined = `${palace.tagline}. ${palace.description}`.replace(/\s+/g, ' ').trim();
  return fitPageDescription(combined);
}

export function isPalaceStage(
  id: string,
  kind: '2d' | '3d' | undefined,
  hasCard: boolean,
  hasStudio: boolean,
): boolean {
  return (
    kind === '2d' ||
    id === 'array-city' ||
    (kind !== '3d' && hasCard && !hasStudio && id !== 'big-o-city')
  );
}

export function buildMemoryWorldsSeo(input: {
  origin: string;
  route: SeoRoute;
  palaces: readonly Palace[];
  worldId?: string | undefined;
  worldKind?: '2d' | '3d' | undefined;
  palaceCards?: readonly PalaceWorldCardMeta[] | undefined;
}): PageSeoOptions {
  const { origin, route, palaces, worldId } = input;
  if (!worldId) {
    const title = pageTitle('2D Palaces & 3D Worlds');
    const trail = [
      { name: 'Memory system', path: route.path },
      { name: '2D/3D Worlds', path: MEMORY_WORLDS_HUB_PATH },
    ];
    return {
      title,
      description: MEMORY_WORLDS_DESCRIPTION,
      path: MEMORY_WORLDS_HUB_PATH,
      robots: 'index,follow',
      structuredData: [
        webPageNode(origin, {
          path: MEMORY_WORLDS_HUB_PATH,
          name: title,
          description: MEMORY_WORLDS_DESCRIPTION,
          breadcrumb: trail,
        }),
        breadcrumbNode(origin, MEMORY_WORLDS_HUB_PATH, trail),
        itemListNode(
          origin,
          MEMORY_WORLDS_HUB_PATH,
          '2D Palaces & 3D Worlds',
          palaces.map((palace) => ({
            name: palace.name,
            path: memoryWorldPath(palace.id),
            description: palace.description,
          })),
        ),
      ],
    };
  }

  const palace = palaces.find((entry) => entry.id === worldId);
  const card = input.palaceCards?.find((entry) => entry.id === worldId);
  const is2D = isPalaceStage(worldId, input.worldKind, !!card, !!palace);
  if (is2D) {
    // Interactive 2D views have no static SEO shell. Preserve their indexing policy.
    if (card)
      return {
        title: pageTitle(card.name),
        description: memoryWorldDescription(card),
        robots: 'noindex,nofollow',
      };
    if (!input.palaceCards) return { title: pageTitle('2D Palaces'), robots: 'noindex,nofollow' };
  }
  if (!palace || is2D) {
    // Unknown IDs stay noindex instead of collapsing onto the hub canonical.
    return { title: pageTitle('World not found'), robots: 'noindex,nofollow' };
  }

  const path = memoryWorldPath(palace.id);
  const title = pageTitle(palace.name);
  const description = memoryWorldDescription(palace);
  const trail = [
    { name: 'Memory system', path: route.path },
    { name: '2D/3D Worlds', path: MEMORY_WORLDS_HUB_PATH },
    { name: palace.name, path },
  ];
  return {
    title,
    description,
    path,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, {
        path,
        name: title,
        description,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, path, trail),
      learningResourceNode(origin, {
        path,
        name: palace.name,
        description,
        teaches: `${palace.tagline} across ${palace.rooms.length} spatial memory rooms`,
        accessibleForFree: true,
      }),
      itemListNode(
        origin,
        path,
        `${palace.name} rooms`,
        palace.rooms.map((room) => ({
          name: room.title,
          description: `${room.floor} · ${room.room}. ${room.useWhen}`.trim(),
        })),
      ),
    ],
  };
}
