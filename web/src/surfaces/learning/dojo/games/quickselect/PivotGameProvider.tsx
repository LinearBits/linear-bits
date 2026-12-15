import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import { countLabel } from '@/lib/utils/plural';
import {
  LEVELS,
  applyMove,
  createState,
  isComplete,
  pivotValue,
  scannedValue,
  type PivotLevel,
  type PivotMove,
  type PivotState,
} from './engine/pivot';

export const PIVOT_GAME_ID = 'quickselect';

export type PivotGameContextValue = DojoGameContextValue<
  PivotLevel,
  {
    state: PivotState;
    /** The marker's length while a partition runs; null once it is parked. */
    marker: number | null;
    /** The wagon under the scan cursor, or null once the side is the question. */
    scanned: number | null;
  }
>;

const PivotGame = createDojoGameContext<PivotGameContextValue>('usePivotGame', 'PivotGameProvider');

export const usePivotGame = PivotGame.useGame;
export const usePivotBoard = PivotGame.useBoard;

export function PivotGameProvider({
  children,
  gameId = PIVOT_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PivotLevel> & { children: ReactNode }) {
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
    showIntro,
    setShowIntro,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [state, setState] = useLevelScopedState<PivotState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: PivotMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'notShorter') {
          failAction(
            `Wagon ${result.value} is longer than the marker ${result.pivot} — leave it on the long end with k.`,
          );
        } else if (result.reason === 'notLonger') {
          failAction(
            `Wagon ${result.value} is shorter than the marker ${result.pivot} — shunt it to the short end with s.`,
          );
        } else if (result.reason === 'atMarker') {
          failAction(
            `The scan has reached the marker ${result.pivot} itself — nothing left to compare, so park it with p.`,
          );
        } else if (result.reason === 'notAtMarker') {
          failAction(
            `Wagon ${result.value} still has to be measured against the marker ${result.pivot} before anything is parked.`,
          );
        } else if (result.reason === 'notScanning') {
          const rank = result.rank ?? 0;
          failAction(
            rank === level.k
              ? `The marker is already parked at rank ${rank}, and that is the rank you want — settle with ↵.`
              : `The marker is already parked at rank ${rank} — the only question left is which end to walk into.`,
          );
        } else if (result.reason === 'notChoosing') {
          failAction(
            `No marker is parked yet: finish measuring this window against ${result.pivot} first.`,
          );
        } else if (result.reason === 'notTheRank') {
          failAction(
            `The marker parked at rank ${result.rank}, and you want rank ${level.k} — that is a different wagon, so keep walking.`,
          );
        } else if (result.reason === 'deadSide') {
          const rank = result.rank ?? 0;
          const dead =
            move.kind === 'right'
              ? 'everything to its right is already too long to matter'
              : 'everything to its left is already too short to matter';
          const nudge = level.k === rank ? ' The marker itself is the answer — settle with ↵.' : '';
          failAction(
            `The marker landed at rank ${rank} and you want rank ${level.k}, so ${dead}.${nudge}`,
          );
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        finishLevel(
          spent,
          `Rank ${level.k} found after ${countLabel(result.state.partitions, 'partition')} — no wagon outside a live window was ever compared.`,
        );
        return;
      }
      const marker = pivotValue(result.state);
      if (result.kind === 'small') {
        setMessage('Shorter than the marker — shunted to the short end, both cursors move on.');
      } else if (result.kind === 'keep') {
        setMessage('Longer than the marker — it stays put and only the scan moves on.');
      } else if (result.kind === 'place') {
        // On a level whose first marker parks on the wanted rank there is no end
        // to walk into, and both `<` and `>` are rejected there — so asking for
        // one would cost the player an action and contradict the board banner.
        const rank = (result.state.pivotIndex ?? 0) + 1;
        setMessage(
          rank === level.k
            ? `Marker parked at rank ${rank}: that slot is final — and rank ${level.k} is the one you want, so settle with ↵.`
            : `Marker parked at rank ${rank}: that slot is final. Which end can still hold rank ${level.k}?`,
        );
      } else {
        const size = result.state.hi - result.state.lo + 1;
        setMessage(
          `${result.kind === 'left' ? 'Short' : 'Long'} end it is — ${countLabel(size, 'wagon')} left in play, marker ${marker}.`,
        );
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      switch (key) {
        case 's':
          step({ kind: 'small' });
          break;
        case 'k':
          step({ kind: 'keep' });
          break;
        case 'p':
          step({ kind: 'place' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'settle' });
          break;
        // `<` and `>` are shifted on QWERTY and dead on some layouts, so the
        // plain letters under the same fingers answer for them.
        case '<':
        case 'a':
          step({ kind: 'left' });
          break;
        case '>':
        case 'd':
          step({ kind: 'right' });
          break;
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
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<PivotGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      marker: pivotValue(state),
      scanned: scannedValue(state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, resetLevel, handleKey],
  );

  return <PivotGame.Provider value={value}>{children}</PivotGame.Provider>;
}
