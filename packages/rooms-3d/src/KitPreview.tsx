import type { ComponentType } from 'react';
import type { Room } from './types';
import { bigOCityAnchorForRoom } from './big-o-city/anchors';
import { CUTAWAY_SIDE } from './shared/placement';
import { ANCHOR_SCALE, PLINTH_HEIGHT, Plinth } from './shared/Plinth';
import { RoomShell } from './shared/RoomShell';
import { StarterAnchor } from './shared/StarterAnchor';
import type { AnchorProps, RoomKitModule, RoomPlacement } from './shared/types';

export type AnchorResolver = (
  palaceId: string,
  roomId: string,
) => ComponentType<AnchorProps> | undefined;

export function KitPreview({
  room,
  palaceId,
  placement,
  kit,
  active = true,
  resolveAnchor = bigOCityAnchorForRoom,
}: {
  room: Room;
  palaceId: string;
  placement: RoomPlacement;
  kit: RoomKitModule;
  active?: boolean | undefined;
  resolveAnchor?: AnchorResolver | undefined;
}) {
  const lights = kit.lights?.(placement) ?? [];
  const Anchor = resolveAnchor(palaceId, room.id);
  return (
    <group name={`${room.archetype}:${room.id}`}>
      <RoomShell placement={placement} surfaces={kit.surfaces} cutawaySide={CUTAWAY_SIDE} />
      <kit.Kit room={placement} locus={{ color: room.color }} detail="high" immersive />
      {lights.map((light, index) => (
        <pointLight
          key={index}
          position={[...light.position]}
          color={light.color}
          intensity={light.intensity}
          distance={light.distance}
          decay={2}
        />
      ))}
      <Plinth color={room.color} order={room.order} />
      {Anchor ? (
        <group position={[0, PLINTH_HEIGHT, 0]} scale={ANCHOR_SCALE}>
          <Anchor color={room.color} active={active} detail="high" />
        </group>
      ) : (
        <StarterAnchor room={room} accent={room.color} />
      )}
    </group>
  );
}
