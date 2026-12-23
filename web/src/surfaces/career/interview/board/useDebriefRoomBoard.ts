import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type * as Y from 'yjs';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getStudioState } from '@/surfaces/career/interview/console/studioStore';
import {
  clearRoomBoardSnapshot,
  getRoomBoardSnapshot,
  subscribeRoomBoardSnapshot,
} from './localIdeaBoardDoc';

/**
 * The room board the debrief shows once the host has left the room.
 */
export function useDebriefRoomBoard(debriefMode: boolean, inRoom: boolean): Y.Doc | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeRoomBoardSnapshot(listener, runtime),
    [runtime],
  );
  const read = useCallback(() => getRoomBoardSnapshot(runtime), [runtime]);
  const roomSnapshot = useSyncExternalStore(subscribe, read, () => null);
  useEffect(() => {
    if (!debriefMode && !inRoom) clearRoomBoardSnapshot(runtime);
  }, [debriefMode, inRoom, runtime]);
  useEffect(
    () => () => {
      if (!getStudioState(runtime).debriefMode) clearRoomBoardSnapshot(runtime);
    },
    [runtime],
  );
  return debriefMode && !inRoom ? roomSnapshot : null;
}
