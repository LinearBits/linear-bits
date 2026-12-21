# @linearbits/realtime

React hooks and a typed WebSocket client for LinearBits rooms: two to ten players, spectators, shared
state, chat, and reactions.

[Example](#example) · [How rooms work](#how-rooms-work) · [Exports](#exports) ·
[Connect to your server](#connect-to-your-server) · [Commands](#commands)

The client talks to the room server in the [LinearBits API](../../backend/README.md#realtime-rooms). It
reconnects after a dropped connection, reclaims your seat, and holds a small queue of messages while it
does. Arcade games, shared boards, and interviews use it. Document sync for boards is a separate service,
the [Hocuspocus relay](../../linear-services/hocuspocus/README.md).

## Install

The package is an npm workspace in this repository and is not published to npm. A workspace package
depends on it with `"@linearbits/realtime": "*"`. React 18.3 or 19 is a peer dependency.

## Example

A shared counter that only the host can change:

```tsx
import {
  fetchNewRoomCode,
  GameRoomProvider,
  useGameRoom,
  usePublishState,
} from '@linearbits/realtime';
import { useEffect, useState } from 'react';

function Counter() {
  const { status, role, players, sharedState, error, connect, disconnect, publishState } =
    useGameRoom();
  const [count, setCount] = useState(0);
  const isHost = role === 'host';

  // Only the host's state is accepted, so everyone else renders `sharedState`.
  usePublishState(isHost && status === 'open', [count], () => publishState({ count }));

  useEffect(() => disconnect, [disconnect]);

  if (status === 'idle') {
    return (
      <button onClick={async () => connect(await fetchNewRoomCode(), 'Ada', { capacity: 4 })}>
        Create room
      </button>
    );
  }
  if (error) return <p role="alert">{error}</p>;

  const shared = (sharedState as { count?: number } | null)?.count ?? 0;
  return (
    <button disabled={!isHost} onClick={() => setCount((n) => n + 1)}>
      {isHost ? count : shared} ({players.length} playing)
    </button>
  );
}

export const App = () => (
  <GameRoomProvider>
    <Counter />
  </GameRoomProvider>
);
```

To send a move instead of shared state, call `send(data)` and listen with `subscribe(handler)`. Pass
`{ to: 'host' }` as the second argument to deliver a message to the host only.

## How rooms work

- **Roles.** The first player is the `host`. Seat 1 is `guest`, later seats are `player`, and anyone past
  the room's capacity is a `spectator`. `requestSeat('player' | 'spectator')` asks to switch.
- **Shared state.** Only the host's `publishState` reaches the room. The server keeps the last value and
  sends it to anyone who joins later.
- **Reconnects.** The client retries up to 10 times with increasing, randomized delays, and pauses while
  the tab is hidden. When it gives up, `error` is `CONNECTION_LOST_ERROR` and `retry()` starts again.
- **Seats.** Each tab keeps one player id per room, so a reload returns to the same seat. Two tabs signed
  in to the same account share one seat, and the newer tab takes it.
- **Size limits.** `send` drops a message over 256 KiB without an error, so split large payloads.
  `publishState` returns `false` and sets `error` when the state is too large.
- **Clocks.** Add `serverClockOffset()` to `Date.now()` to read the server's time. A timer that you publish
  as an end time then ends at the same moment on every device.

## Exports

Everything comes from the package root.

| Export                                                                     | Purpose                                                    |
| -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `GameRoomProvider`, `useGameRoom`, `useGameRoomOptional`                   | One room connection shared through context                 |
| `useRoom`                                                                  | The same connection without a provider                     |
| `usePublishState`                                                          | Publishes host state from an effect without an update loop |
| `RoomCommsProvider`, `useRoomComms`, `useRoomCommsOptional`                | Chat, reactions, ready state, and results                  |
| `RealtimeProfileContext`, `useRealtimeProfile`                             | Tells the comms layer which account is signed in           |
| `configureRealtimeServer`, `resetRealtimeServerConfig`                     | Server address and timeout overrides                       |
| `fetchNewRoomCode`, `makeRoomCode`, `normalizeRoomCode`, `gameServerWsUrl` | Room codes and URLs                                        |
| `createServerClock`                                                        | The clock estimate on its own                              |
| `parseServerMessage`, `isPlayerRole`                                       | Protocol helpers                                           |
| `SIGN_IN_REQUIRED_ERROR`, `KICKED_ERROR`, `CONNECTION_LOST_ERROR`          | Values of `error` that your page may want to handle        |
| `Peer`, `Role`, `ServerMessage`, `GameRoomApi`, `ConnectOptions`           | Types                                                      |

`RoomCommsProvider` reads the room from context, so render it inside `GameRoomProvider`.

## Connect to your server

By default the client uses `VITE_API_SERVER_URL`. In development without that variable it uses port 8070
on the current host. In a production build it uses the page's own origin. To choose the address yourself:

```ts
import { configureRealtimeServer } from '@linearbits/realtime';

configureRealtimeServer({
  httpBase: () => 'https://api.example.com',
  hasConfiguredServer: () => true,
});
```

The WebSocket address comes from the same base, with `http` replaced by `ws`.

## Commands

From the repository root:

```bash
npm run typecheck:realtime
npm run test:realtime
npm run build -w @linearbits/realtime
```

## Boundaries

- The package never interprets game messages. Validate every payload that you receive from another player.
- It has no dependency on the web app or on other LinearBits packages.
- The wire format lives in [`src/protocol.ts`](src/protocol.ts) and must match the Go server. Change both
  in one pull request.

## License

MIT — Copyright (c) 2026 Ahmed Abdelmaaboud and LinearBits Contributors.
