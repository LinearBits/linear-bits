import { createContext, useContext, type ReactNode } from 'react';
import { GameRoomProvider, RoomCommsProvider } from '@/surfaces/collaboration/realtime';

/** Seats in a toolkit room; the games hub caps rooms at 8 and overflow spectates. */
export const TOOLKIT_CAPACITY = 8;

const ToolkitScopeContext = createContext(false);

/**
 * Mounts the toolkit's own realtime room unless an ancestor toolkit scope
 * already did. The marker matters: the interview canvas sits inside
 * `CanvasCollabProvider`, which mounts a `GameRoomProvider` for the hub room,
 * and the toolkit must never reuse that one — it would connect the canvas
 * session to a poker room. Only a toolkit scope counts as "already mounted".
 */
export function ToolkitRoomScope({ children }: { children: ReactNode }) {
  const inScope = useContext(ToolkitScopeContext);
  if (inScope) return <>{children}</>;
  return (
    <ToolkitScopeContext.Provider value={true}>
      <GameRoomProvider>
        <RoomCommsProvider>{children}</RoomCommsProvider>
      </GameRoomProvider>
    </ToolkitScopeContext.Provider>
  );
}
