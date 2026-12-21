# @linearbits/rooms-3d

A React Three Fiber scene that draws memory-palace rooms, with five palaces of room data and twelve
furniture kits.

[Example](#example) · [Palaces](#palaces) · [Exports](#exports) · [Draw your own rooms](#draw-your-own-rooms) ·
[Commands](#commands)

Each room stands for one idea, such as a hash map or binary search. `RoomScene` draws the room, its light,
and an object that anchors the idea. The [3D Rooms Studio](../../web/src/surfaces/learning/rooms-studio/README.md)
in the web app is the main user. The package draws the 3D scene only, so your page supplies the text and
layout around it.

## Install

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/rooms-3d": "*"` and provides these peers: `react` and `react-dom` 18.3 or
19, `three` 0.170 or newer, `@react-three/fiber` 9 or newer, and `@react-three/drei` 10 or newer.

React Three Fiber 9 targets React 19. Check its own requirements before you pair it with React 18.

## Example

```tsx
import { BIG_O_CITY_KIT_ROOMS, PALACES, RoomScene, roomFor } from '@linearbits/rooms-3d';

const palace = PALACES.find((item) => item.id === 'big-o-city')!;

export function HashMarket() {
  return (
    <RoomScene
      palace={palace}
      room={roomFor(palace, 'city-hash-market')}
      rooms={{ kits: BIG_O_CITY_KIT_ROOMS }}
      active
      classNames={{
        canvasRoot: 'room-canvas',
        host: 'room-host',
        focusButton: 'room-focus',
        status: 'room-status',
      }}
      rendererFallback="The room notes are still available below."
    />
  );
}
```

The scene adds no styles. Give the `host` and `canvasRoot` classes a width and height, or the canvas has no
size. Set `active` to `false` when the scene is off screen, so its objects stop moving.

`RoomScene` handles these cases itself:

- **One WebGL context.** Every scene on the page shares one canvas, which moves to the scene that mounted
  last. Render one `RoomScene` at a time.
- **Keyboard control.** Shift and the arrow keys orbit. Plus and minus zoom.
- **Reduced motion.** The scene follows the `prefers-reduced-motion` setting.
- **Failures.** A room that fails to load offers a retry. If the device cannot create a WebGL context, the
  scene shows `rendererFallback` after its own message.

## Palaces

| Id                      | Name                  | Floors | Rooms |
| ----------------------- | --------------------- | ------ | ----- |
| `algorithms-house`      | Algorithms House      | 3      | 24    |
| `algorithms-quest`      | Algorithms Quest      | 3      | 24    |
| `big-o-city`            | Big O City            | 2      | 16    |
| `data-structures-cabin` | Data Structures Cabin | 2      | 12    |
| `graph-manor`           | Graph Manor           | 1      | 2     |

`PALACES` holds all five in display order, and `ROOM_COUNT` is their total. Importing the package root or
`@linearbits/rooms-3d/rooms` loads all of the palace data. To load one palace, import its file:
`@linearbits/rooms-3d/data/graph-manor.json`.

## Exports

| Export                                                  | Purpose                                                         |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| `RoomScene`                                             | The full scene: canvas, camera, light, loading, and errors      |
| `PALACES`, `ROOM_COUNT`, `roomFor`                      | Palace data and lookup. `roomFor` falls back to the first room  |
| `KIT_LOADERS`, `createKitRooms`, `BIG_O_CITY_KIT_ROOMS` | The furniture kits, each loaded on demand                       |
| `KitPreview`                                            | One furnished room without the canvas, for a scene that you own |
| `daylightColors`, `roomHaze`, `ROOM_*`                  | Lighting values                                                 |
| `cameraHeight`, `closestCameraDistance`, `CAMERA_*`     | Camera limits                                                   |
| `Palace`, `Room`, `RoomArchetype`, `Side`               | Types                                                           |

Each source module also has its own path, such as `@linearbits/rooms-3d/RoomScene` and
`@linearbits/rooms-3d/shared/primitives`.

The kits are `hall`, `lounge`, `dining`, `kitchen`, `library`, `study`, `store`, `workshop`, `utility`,
`sleeping`, `gallery`, and `conservatory`. A room's `archetype` picks its kit.

## Draw your own rooms

`createKitRooms` takes a function that returns the anchor object for a room. Return `undefined` to use the
plain starter anchor. The function receives the palace id and the room id.

For a room built entirely by hand, pass it in `rooms.authored` under the key `<palaceId>:<roomId>`.

The web app has an example of each: [`rooms/kitRooms.tsx`](../../web/src/surfaces/learning/rooms-studio/rooms/kitRooms.tsx)
supplies anchors, and [`rooms/index.ts`](../../web/src/surfaces/learning/rooms-studio/rooms/index.ts) lists the rooms
built by hand.

To add a room to LinearBits, follow
[Drop-in 3D memory rooms](../../docs/EXTENDING.md#drop-in-3d-memory-rooms).

## Commands

From the repository root:

```bash
npm run typecheck -w @linearbits/rooms-3d
npm test -w @linearbits/rooms-3d
npm run build -w @linearbits/rooms-3d
```

## Boundaries

- The package imports nothing from the web app or from other LinearBits packages.
- Colors and motion belong here. Lesson text, progress, and navigation belong to the host page.

## License

MIT — Copyright (c) 2026 Ahmed Abdelmaaboud and LinearBits Contributors.
