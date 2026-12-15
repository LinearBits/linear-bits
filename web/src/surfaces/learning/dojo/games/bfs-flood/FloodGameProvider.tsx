import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoFanfare, playDojoMelody, playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  createState,
  expandAt,
  isComplete,
  maxDistance,
  parseGrid,
  referenceDistances,
  type FloodLevel,
  type FloodState,
  type ParsedGrid,
} from './engine/flood';
import { countLabel } from '@/lib/utils/plural';

export const FLOOD_GAME_ID = 'bfs-flood';

export type FloodGameContextValue = DojoGameContextValue<
  FloodLevel,
  {
    parsed: ParsedGrid;
    /** Reference BFS distances for the whole grid (tint scaling, a11y). */
    reference: number[][];
    maxDist: number;
    state: FloodState;
  }
>;

const FloodGame = createDojoGameContext<FloodGameContextValue>('useFloodGame', 'FloodGameProvider');

export const useFloodGame = FloodGame.useGame;
export const useFloodBoard = FloodGame.useBoard;

export function FloodGameProvider({
  children,
  gameId = FLOOD_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<FloodLevel> & { children: ReactNode }) {
  const levelSet = useDojoLevelSet(levelList);
  const shell = useDojoGameShell({ gameId, ...levelSet });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    complete,
    setShowIntro,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const parsed = useMemo(() => parseGrid(level.grid), [level]);
  const reference = useMemo(() => referenceDistances(parsed), [parsed]);
  const maxDist = useMemo(() => maxDistance(reference), [reference]);

  const [state, setState] = useState<FloodState>(() => createState(parsed));

  // Reset synchronously during render so no frame ever pairs the new level's
  // grid with the previous level's state (a mismatch crashes FloodBoard).
  const [renderedLevelId, setRenderedLevelId] = useState(levelId);
  if (renderedLevelId !== levelId) {
    setRenderedLevelId(levelId);
    setState(createState(parsed));
    resetShell();
    setShowIntro(true);
  }

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(parsed));
  }, [parsed, resetShell]);

  const pickFrontier = useCallback(
    (pos: number) => {
      const result = expandAt(parsed, state, pos);
      if (!result.ok) {
        if (result.reason === 'outOfRange') {
          failAction(
            `The queue holds only ${countLabel(state.queue.length, 'cell')} — there is no #${pos}.`,
          );
        } else if (result.reason === 'notHead') {
          const cell = state.queue[pos - 1]!;
          const head = state.queue[0]!;
          failAction(
            `Cell #${pos} at (${cell.r},${cell.c}) was discovered later — BFS serves the oldest first (FIFO). Expand #1 at (${head.r},${head.c}).`,
          );
        } else {
          failAction('The queue is empty — nothing left to expand.');
        }
        return;
      }

      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);

      const d = result.expandedDist;
      const found = result.discoveredCells.length;
      if (isComplete(parsed, result.state)) {
        if (parsed.star) {
          const sd = result.state.dist[parsed.star.r]![parsed.star.c]!;
          finishLevel(
            spent,
            `Star discovered — shortest path: ${countLabel(sd, 'step')}. BFS reaches everything at distance ${sd} before anything at ${sd + 1}.`,
            playDojoFanfare,
          );
        } else {
          finishLevel(
            spent,
            `Fully flooded — every cell wears its true shortest distance from the spring${parsed.sources.length > 1 ? 's' : ''}.`,
            playDojoFanfare,
          );
        }
        return;
      }

      if (found > 0) {
        playDojoMelody(result.discoveredCells.map((_, i) => d + 1 + i));
        setMessage(
          `Expanded the head at distance ${d} — ${countLabel(found, 'neighbor')} join${found === 1 ? 's' : ''} the tail at distance ${d + 1}.`,
        );
      } else {
        playDojoTone(d);
        setMessage(
          `Expanded the head at distance ${d} — no new cells; the ripple already passed here.`,
        );
      }
    },
    [actions, failAction, finishLevel, parsed, setActions, setError, setMessage, state],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      if (key >= '1' && key <= '9') {
        pickFrontier(Number(key));
      } else {
        switch (key) {
          case 'Enter':
          case ' ':
            pickFrontier(1);
            break;
          case 'r':
          case 'Escape':
            resetLevel();
            break;
          case '[':
            stepLevel(-1);
            break;
          case ']':
            stepLevel(1);
            break;
          default:
            handled = false;
        }
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, pickFrontier, resetLevel, setShowIntro, stepLevel],
  );

  const value = useMemo<FloodGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      parsed,
      reference,
      maxDist,
      state,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, parsed, reference, maxDist, state, resetLevel, handleKey],
  );

  return <FloodGame.Provider value={value}>{children}</FloodGame.Provider>;
}
