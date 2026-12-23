/** Shared WebSocket room transport for games arcade and canvas collaboration. */
import { apiServerHttpBase, hasConfiguredApiServer, timeoutSignal } from '@linearbits/shared/api';
import { clearCachedRoomPids, configureRealtimeServer } from '@linearbits/realtime';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

configureRealtimeServer({
  httpBase: apiServerHttpBase,
  hasConfiguredServer: hasConfiguredApiServer,
  timeoutSignal,
});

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
  useGameRoom,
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
export { RealtimeProfileBridge } from './RealtimeProfileBridge';

onAccountStateCleared(clearCachedRoomPids);
