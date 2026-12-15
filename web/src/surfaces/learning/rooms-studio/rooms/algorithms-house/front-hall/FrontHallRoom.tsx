import hallKit from '@linearbits/rooms-3d/shared/kits/hall';
import { AuthoredRoom } from '@linearbits/rooms-3d/shared/AuthoredRoom';
import { TwoPointersCrossover } from './TwoPointersAnchor';
import type { RoomPlacement } from '@linearbits/rooms-3d/shared/types';

export function FrontHallRoom({
  color,
  placement,
  active,
}: {
  color: string;
  placement: RoomPlacement;
  active?: boolean;
}) {
  return (
    <AuthoredRoom
      name="algorithms-house:front-hall"
      color={color}
      placement={placement}
      order={1}
      kit={hallKit}
      Anchor={TwoPointersCrossover}
      active={active}
    />
  );
}
