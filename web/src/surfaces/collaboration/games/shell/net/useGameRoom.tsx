import { useMemo } from 'react';
import {
  useGameRoom as usePackageGameRoom,
  type GameRoomApi,
  type Peer,
} from '@linearbits/realtime';

export { GameRoomProvider } from '@linearbits/realtime';
export type { Peer } from '@linearbits/realtime';

/** The room API plus `peer`, which the shared transport dropped. */
export interface ArcadeRoomApi extends GameRoomApi {
  /** The first other player — the two-player games' opponent. */
  peer: Peer | null;
}

export function useGameRoom(): ArcadeRoomApi {
  const room = usePackageGameRoom();
  return useMemo(() => {
    const selfId = room.self?.id;
    return { ...room, peer: room.players.find((p) => p.id !== selfId) ?? null };
  }, [room]);
}
