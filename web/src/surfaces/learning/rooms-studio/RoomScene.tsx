import { useState } from 'react';
import {
  RoomScene as SharedRoomScene,
  type RoomSceneClassNames,
  type RoomSceneRooms,
} from '@linearbits/rooms-3d/RoomScene';
import type { Palace, Room } from '@linearbits/rooms-3d/rooms';
import { useRoom3DEngagement } from '@/surfaces/learning/rooms-studio/useRoom3DEngagement';
import { AUTHORED_ROOMS } from './rooms/index';
import { KIT_ROOMS } from './rooms/kitRooms';

const STUDIO_ROOMS: RoomSceneRooms = { kits: KIT_ROOMS, authored: AUTHORED_ROOMS };

const STUDIO_SCENE_CLASSES: RoomSceneClassNames = {
  canvasRoot: 'rooms-studio__canvas-root',
  host: 'rooms-studio__canvas-host',
  focusButton: 'rooms-studio__scene-focus',
  status: 'rooms-studio__scene-loading',
};

/** Rooms Studio's 3D room: the shared scene, plus Learn's 3D-activation metric. */
export function RoomScene({
  room,
  palace,
  active,
  rendererFallback,
}: {
  room: Room;
  palace: Palace;
  active: boolean;
  rendererFallback?: string | undefined;
}) {
  const [readyRoomKey, setReadyRoomKey] = useState<string | null>(null);
  // Counted once the room has actually rendered, not when its viewport shows:
  // a room that fails to load was never a 3D activation.
  useRoom3DEngagement(active && readyRoomKey === `${palace.id}:${room.id}`, palace.id, room.id);
  return (
    <SharedRoomScene
      room={room}
      palace={palace}
      rooms={STUDIO_ROOMS}
      active={active}
      classNames={STUDIO_SCENE_CLASSES}
      rendererFallback={rendererFallback}
      onReady={setReadyRoomKey}
    />
  );
}
