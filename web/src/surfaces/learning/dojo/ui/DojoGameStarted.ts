import { useEffect } from 'react';
import { markDojoGameStarted } from '@/store/dojo/dojoDialogStore';

/**
 * Counts one play of the dialog's game. Render it beside the game, inside every
 * gate that can wall it (the `games` plan, the session gate, a problem's own
 * catalog access), so a walled open records nothing.
 */
export function DojoGameStarted({ gameId }: { gameId: string }): null {
  useEffect(() => markDojoGameStarted(gameId), [gameId]);
  return null;
}
