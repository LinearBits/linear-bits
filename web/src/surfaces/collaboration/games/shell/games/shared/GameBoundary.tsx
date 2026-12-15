import type { ComponentType } from 'react';
import { PanelBoundary } from '@linearbits/sdk/ui';
import { useArcadeStrings } from '../../locale';

/**
 * Keeps a crash inside the game area: the roster, chat, and Change game stay
 * usable. Try again remounts the game; games that mirror their match into the
 * room's shared state pick it back up. A crash on the game's first render, or
 * while focus has fallen to the page, moves focus to Try again.
 */
export function guardGame(Game: ComponentType): ComponentType {
  function GuardedGame() {
    const t = useArcadeStrings();
    return (
      <PanelBoundary
        what="the game"
        title={t.room.matchCrashed}
        hint={t.room.matchCrashedHint}
        retryLabel={t.status.retry}
        fallbackClassName="w-full"
        focusOnCrash
      >
        <Game />
      </PanelBoundary>
    );
  }
  GuardedGame.displayName = `Guarded(${Game.displayName ?? Game.name})`;
  return GuardedGame;
}
