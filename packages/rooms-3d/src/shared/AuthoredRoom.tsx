import type { ComponentType } from 'react';
import { CUTAWAY_SIDE } from './placement';
import { ANCHOR_SCALE, PLINTH_HEIGHT, Plinth } from './Plinth';
import { RoomShell } from './RoomShell';
import type { AnchorProps, RoomKitModule, RoomPlacement } from './types';

export function AuthoredRoom({
  name,
  placement,
  color,
  order,
  kit,
  Anchor,
  active = true,
}: {
  name: string;
  placement: RoomPlacement;
  color: string;
  order: number;
  kit: RoomKitModule;
  Anchor: ComponentType<AnchorProps>;
  active?: boolean | undefined;
}) {
  const lights = kit.lights?.(placement) ?? [];
  return (
    <group name={name}>
      <RoomShell placement={placement} surfaces={kit.surfaces} cutawaySide={CUTAWAY_SIDE} />
      <kit.Kit room={placement} locus={{ color }} detail="high" immersive />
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
      <Plinth color={color} order={order} />
      <group position={[0, PLINTH_HEIGHT, 0]} scale={ANCHOR_SCALE}>
        <Anchor color={color} active={active} detail="high" />
      </group>
    </group>
  );
}
