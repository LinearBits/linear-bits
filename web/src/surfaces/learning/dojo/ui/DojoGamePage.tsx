import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { DojoArena } from './arena/DojoArena';
import { pressableShortcuts } from './DojoControlDock';
import { DojoBriefDetailContext } from './DojoGameCards';
import type { DojoGuidedAction, DojoStep } from './DojoStage';
import { useDojoNavLevels } from './dojoNav';
import { useDojoGameKeyboard } from './useDojoGameKeyboard';
import type { DojoGameContextValue } from './dojoGameContext';

/**
 * What the page frame reads off a game's context. Taken as a `Pick` of the
 * context type rather than restated, so a rename in the shell fails here
 * instead of silently leaving the frame reading a field no game publishes.
 */
type DojoGameFrameFields = Pick<
  DojoGameContextValue<{
    id: string;
    par: number;
    title: string;
    objective: string;
    lesson: string;
  }>,
  | 'gameId'
  | 'levelId'
  | 'level'
  | 'levels'
  | 'levelIds'
  | 'progress'
  | 'selectLevel'
  | 'totalStars'
  | 'handleKey'
  | 'resetLevel'
  | 'shakeRef'
  | 'actions'
  | 'complete'
>;

export interface DojoGamePageProps {
  /** The game's context value — every dojo game's satisfies this. */
  game: DojoGameFrameFields;
  /** Key rows for the controller under the stage; each key is also a clickable cap. */
  controls: DojoStep[];
  /** Chips above the board: whatever the game counts beyond moves. */
  status: ReactNode;
  board: ReactNode;
  /** Feedback line under the board. */
  message: ReactNode;
  /** State-aware guided action; omitted when the game has no reliable next move. */
  guidedAction?: DojoGuidedAction | null | undefined;
  /** Overlays above the stage — the intro briefing and the outcome card. */
  children: ReactNode;
}

/**
 * The page every dojo game is: the arena with its mission card, the game's
 * board, the controller, and the game's overlays above it.
 *
 * All 58 game pages wrote this block out by hand, and identically — the same
 * eight frame props, computed the same way from the same context fields, down
 * to `levelIds.length * 3` for the star total. Identical by hand is identical
 * only until it isn't: a game that mistyped `maxStars` would have shown a
 * footer that never filled, and nothing would have caught it. The frame's
 * wiring lives here once; a game contributes only what is actually its own.
 *
 * The window key listener is registered here too, for the same reason: it is
 * the page that owns the keyboard, not the provider, and one owner means a key
 * can never be handled twice.
 */
export function DojoGamePage({
  game,
  controls,
  status,
  board,
  message,
  guidedAction,
  children,
}: DojoGamePageProps) {
  const { gameId, levelId, level, levels, levelIds, progress, selectLevel, handleKey, resetLevel } =
    game;
  const [briefDetail, setBriefDetail] = useState<string | undefined>();
  const navLevels = useDojoNavLevels(levels, levelIds, progress);
  const pressKey = useCallback((key: string) => void handleKey(key), [handleKey]);

  // Restart is the mission card's button, so the legend's own restart row goes —
  // only a row that IS a restart: a move whose help merely mentions restarting
  // ("the run restarts here") keeps its key.
  const controllerKeys = useMemo(
    () => controls.filter(([, help]) => !/^restart\b/i.test(help.trim())),
    [controls],
  );
  // The restart button advertises `r`, and in the dialog Esc closes instead of
  // restarting — so `r` restarts every game whose own moves leave it free.
  const rIsMove = useMemo(
    () =>
      controllerKeys.some(([key]) =>
        pressableShortcuts(key).some((press) => press.key.toLowerCase() === 'r'),
      ),
    [controllerKeys],
  );
  const handlePageKey = useCallback(
    (key: string) => {
      if (handleKey(key)) return true;
      if (key !== 'r' || rIsMove) return false;
      resetLevel();
      return true;
    },
    [handleKey, resetLevel, rIsMove],
  );
  useDojoGameKeyboard(handlePageKey);

  return (
    <DojoArena
      gameId={gameId}
      levels={navLevels}
      activeLevelId={levelId}
      onSelectLevel={selectLevel}
      totalStars={game.totalStars}
      maxStars={levelIds.length * 3}
      level={level}
      detail={briefDetail}
      actions={game.actions}
      complete={game.complete}
      status={status}
      board={board}
      message={message}
      controls={controllerKeys}
      guidedAction={guidedAction ?? null}
      onKey={pressKey}
      onRestart={resetLevel}
      restartKey={rIsMove ? null : 'r'}
      stageRef={game.shakeRef}
    >
      <DojoBriefDetailContext.Provider value={setBriefDetail}>
        {children}
      </DojoBriefDetailContext.Provider>
    </DojoArena>
  );
}
