import { Suspense, type LazyExoticComponent } from 'react';
import { BoxIcon } from 'lucide-react';
import type { Palace, Room } from '@linearbits/rooms-3d/rooms';
import { CityFrame } from './CityFrame';
import type { RoomScene } from './RoomScene';

export function StudioScene({
  webgl,
  cityOrigin,
  room,
  palace,
  active,
  hint,
  SceneView,
  onChamber,
}: {
  readonly webgl: boolean;
  readonly cityOrigin: string;
  readonly room: Room;
  readonly palace: Palace;
  readonly active: boolean;
  readonly hint: string;
  readonly SceneView: LazyExoticComponent<typeof RoomScene>;
  readonly onChamber: (chamber: string) => void;
}) {
  if (webgl && cityOrigin) {
    return <CityFrame origin={cityOrigin} chamber={room.id} onChamber={onChamber} />;
  }
  if (!webgl) {
    return (
      <div className="rooms-studio__scene-fallback">
        <BoxIcon size={40} aria-hidden="true" />
        <strong>{room.room}</strong>
        <span>3D preview needs a browser with WebGL. {hint}</span>
      </div>
    );
  }
  return (
    <Suspense
      fallback={
        <div className="rooms-studio__scene-fallback" role="status">
          Preparing the room…
        </div>
      }
    >
      <SceneView room={room} palace={palace} active={active} rendererFallback={hint} />
    </Suspense>
  );
}
