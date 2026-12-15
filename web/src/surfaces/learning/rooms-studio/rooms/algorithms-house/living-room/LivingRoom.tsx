import { AuthoredRoom } from '@linearbits/rooms-3d/shared/AuthoredRoom';
import type { RoomPlacement } from '@linearbits/rooms-3d/shared/types';
import loungeKit from '@linearbits/rooms-3d/shared/kits/lounge';
import { SlidingWindowCrossover } from './SlidingWindowAnchor';

export function LivingRoom({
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
      name="algorithms-house:living-room"
      color={color}
      placement={placement}
      order={2}
      kit={loungeKit}
      Anchor={SlidingWindowCrossover}
      active={active}
    />
  );
}
