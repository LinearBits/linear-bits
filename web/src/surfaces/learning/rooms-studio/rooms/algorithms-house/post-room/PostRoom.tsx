import { AuthoredRoom } from '@linearbits/rooms-3d/shared/AuthoredRoom';
import type { RoomPlacement } from '@linearbits/rooms-3d/shared/types';
import galleryKit from '@linearbits/rooms-3d/shared/kits/gallery';
import { HashMapCrossover } from './HashMapAnchor';

export function PostRoom({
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
      name="algorithms-house:post-room"
      color={color}
      placement={placement}
      order={4}
      kit={galleryKit}
      Anchor={HashMapCrossover}
      active={active}
    />
  );
}
