import { AuthoredRoom } from '@linearbits/rooms-3d/shared/AuthoredRoom';
import type { RoomPlacement } from '@linearbits/rooms-3d/shared/types';
import kitchenKit from '@linearbits/rooms-3d/shared/kits/kitchen';
import { PrefixSumCrossover } from './PrefixSumAnchor';

export function KitchenCounter({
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
      name="algorithms-house:kitchen-counter"
      color={color}
      placement={placement}
      order={3}
      kit={kitchenKit}
      Anchor={PrefixSumCrossover}
      active={active}
    />
  );
}
