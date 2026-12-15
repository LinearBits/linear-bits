import { lazy, type ComponentType } from 'react';
import type { Room, RoomArchetype } from './types';
import { bigOCityAnchorForRoom } from './big-o-city/anchors';
import { KitPreview, type AnchorResolver } from './KitPreview';
import type { RoomKitModule, RoomPlacement } from './shared/types';

export type KitRoomPreviewProps = {
  room: Room;
  palaceId: string;
  placement: RoomPlacement;
  active?: boolean;
};

export const KIT_LOADERS = {
  hall: () => import('./shared/kits/hall'),
  lounge: () => import('./shared/kits/lounge'),
  dining: () => import('./shared/kits/dining'),
  kitchen: () => import('./shared/kits/kitchen'),
  library: () => import('./shared/kits/library'),
  study: () => import('./shared/kits/study'),
  store: () => import('./shared/kits/store'),
  workshop: () => import('./shared/kits/workshop'),
  utility: () => import('./shared/kits/utility'),
  sleeping: () => import('./shared/kits/sleeping'),
  gallery: () => import('./shared/kits/gallery'),
  conservatory: () => import('./shared/kits/conservatory'),
} satisfies Record<RoomArchetype, () => Promise<{ default: RoomKitModule }>>;

function kitRoom(
  loader: () => Promise<{ default: RoomKitModule }>,
  resolveAnchor: AnchorResolver,
): ComponentType<KitRoomPreviewProps> {
  return lazy(async () => {
    const { default: kit } = await loader();
    return {
      default: (props: KitRoomPreviewProps) => (
        <KitPreview {...props} kit={kit} resolveAnchor={resolveAnchor} />
      ),
    };
  });
}

export function createKitRooms(
  resolveAnchor: AnchorResolver = bigOCityAnchorForRoom,
): Readonly<Record<RoomArchetype, ComponentType<KitRoomPreviewProps>>> {
  return Object.fromEntries(
    Object.entries(KIT_LOADERS).map(([archetype, loader]) => [
      archetype,
      kitRoom(loader, resolveAnchor),
    ]),
  ) as Readonly<Record<RoomArchetype, ComponentType<KitRoomPreviewProps>>>;
}

export const BIG_O_CITY_KIT_ROOMS = createKitRooms(bigOCityAnchorForRoom);
