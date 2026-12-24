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
  GameRoomProvider,
  RoomCommsProvider,
  apiServerHttpBase,
  chatAuthorKey,
  fetchNewRoomCode,
  hasConfiguredServer,
  normalizeRoomCode,
  useGameRoom,
  useGameRoomOptional,
  usePublishState,
  useRoomComms,
  useRoomCommsOptional,
} from '@linearbits/realtime';
export type { GameRoomApi, Peer, RelayOptions, Role, RoomStatus } from '@linearbits/realtime';
export { RealtimeProfileBridge } from './RealtimeProfileBridge';

onAccountStateCleared(clearCachedRoomPids);
