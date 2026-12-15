import { useEffect, useSyncExternalStore } from 'react';
import type * as Y from 'yjs';
import { getStudioState } from '@/surfaces/career/interview/console/studioStore';
import {
  clearRoomBoardSnapshot,
  getRoomBoardSnapshot,
  subscribeRoomBoardSnapshot,
} from './localIdeaBoardDoc';

/**
 * The room board the debrief shows once the host has left the room. Finishing
 * the debrief returns the host to their own board; leaving the page drops the
 * copy only when no debrief is open, so a host who steps away mid-debrief
 * comes back to the candidate's board, not the prep board.
 */
export function useDebriefRoomBoard(debriefMode: boolean, inRoom: boolean): Y.Doc | null {
  const roomSnapshot = useSyncExternalStore(
    subscribeRoomBoardSnapshot,
    getRoomBoardSnapshot,
    () => null,
  );
  useEffect(() => {
    if (!debriefMode && !inRoom) clearRoomBoardSnapshot();
  }, [debriefMode, inRoom]);
  useEffect(
    () => () => {
      if (!getStudioState().debriefMode) clearRoomBoardSnapshot();
    },
    [],
  );
  return debriefMode && !inRoom ? roomSnapshot : null;
}
