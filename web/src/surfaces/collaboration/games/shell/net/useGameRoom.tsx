import { useMemo } from 'react';
import {
  useGameRoom as usePackageGameRoom,
  type GameRoomApi,
  type Peer,
} from '@linearbits/realtime';

export {
  CONNECTION_LOST_ERROR,
  GameRoomProvider,
  KICKED_ERROR,
  RealtimeProfileContext,
  RoomCommsProvider,
  SERVER_CLOCK_WINDOW,
  SIGN_IN_REQUIRED_ERROR,
  apiServerHttpBase,
  chatAuthorKey,
  clearCachedRoomPids,
  configureRealtimeServer,
  createServerClock,
  fetchNewRoomCode,
  gameServerWsUrl,
  hasConfiguredApiServer,
  hasConfiguredServer,
  isPlayerRole,
  makePlayerId,
  makeRoomCode,
  normalizeRoomCode,
  parseServerMessage,
  resetRealtimeServerConfig,
  useGameRoomOptional,
  usePublishState,
  useRealtimeProfile,
  useRoom,
  useRoomComms,
  useRoomCommsOptional,
} from '@linearbits/realtime';
export type {
  ChatMessage,
  ConnectOptions,
  GameRoomApi,
  Identity,
  JoinOpts,
  Peer,
  Reaction,
  RealtimeProfile,
  RealtimeServerConfig,
  RelayOptions,
  Role,
  RoomApi,
  RoomComms,
  RoomStatus,
  ServerClock,
  ServerMessage,
} from '@linearbits/realtime';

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
