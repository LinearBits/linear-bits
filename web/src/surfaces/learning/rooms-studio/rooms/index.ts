import { lazy } from 'react';
import type { AuthoredRoomSpec as AuthoredRoom } from '@linearbits/rooms-3d/shared/types';

/** Every authored room so far frames the same way; pass overrides when one does not. */
function authoredRoom(
  load: () => Promise<{ default: AuthoredRoom['component'] }>,
  framing: Partial<Omit<AuthoredRoom, 'component'>> = {},
): AuthoredRoom {
  return {
    component: lazy(load),
    camera: [0, 3.4, 6.8],
    minDistance: 3.5,
    maxDistance: 9,
    azimuthLimit: 0.8,
    ...framing,
  };
}

type AuthoredRoomModule = {
  roomKey?: string;
  roomSpec?: AuthoredRoom;
  default?: AuthoredRoom & { key?: string };
};

const discoveredRoomModules = import.meta.glob<AuthoredRoomModule>('./*/*/room.tsx', {
  eager: true,
});

const DISCOVERED_ROOMS: Record<string, AuthoredRoom> = Object.fromEntries(
  Object.entries(discoveredRoomModules).flatMap(([filePath, mod]) => {
    const spec = mod.roomSpec ?? mod.default;
    if (!spec) return [];
    const match = /^\.\/([^/]+)\/([^/]+)\/room\.tsx$/.exec(filePath);
    const key =
      mod.roomKey ??
      (mod.default && 'key' in mod.default ? mod.default.key : undefined) ??
      (match ? `${match[1]}:${match[2]}` : undefined);
    return key ? [[key, spec] as const] : [];
  }),
);

/**
 * Hand-built rooms keyed `${palaceId}:${roomId}`; anything else renders from its archetype kit.
 * Drop-in rooms under `rooms/<palace>/<room>/room.tsx` are discovered automatically.
 */
export const AUTHORED_ROOMS: Readonly<Record<string, AuthoredRoom>> = {
  ...DISCOVERED_ROOMS,
  'algorithms-house:two-pointers': authoredRoom(() =>
    import('./algorithms-house/front-hall/FrontHallRoom').then((m) => ({
      default: m.FrontHallRoom,
    })),
  ),
  'algorithms-house:sliding-window': authoredRoom(() =>
    import('./algorithms-house/living-room/LivingRoom').then((m) => ({ default: m.LivingRoom })),
  ),
  'algorithms-house:prefix-sum': authoredRoom(() =>
    import('./algorithms-house/kitchen-counter/KitchenCounter').then((m) => ({
      default: m.KitchenCounter,
    })),
  ),
  'algorithms-house:hash-map': authoredRoom(() =>
    import('./algorithms-house/post-room/PostRoom').then((m) => ({ default: m.PostRoom })),
  ),
};
