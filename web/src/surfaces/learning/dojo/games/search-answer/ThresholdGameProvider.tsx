import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { countLabel } from '@/lib/utils/plural';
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
import {
  LEVELS,
  applyMove,
  checkSummary,
  createState,
  dialMid,
  isComplete,
  windowWidth,
  type ThresholdHalf,
  type ThresholdLevel,
  type ThresholdMove,
  type ThresholdState,
} from './engine/threshold';

export const THRESHOLD_GAME_ID = 'search-answer';

export type ThresholdGameContextValue = DojoGameContextValue<
  ThresholdLevel,
  {
    state: ThresholdState;
    /** Where `m` would put the dial next, or null while a verdict is waiting. */
    nextMid: number | null;
  }
>;

const ThresholdGame = createDojoGameContext<ThresholdGameContextValue>(
  'useThresholdGame',
  'ThresholdGameProvider',
);

export const useThresholdGame = ThresholdGame.useGame;
export const useThresholdBoard = ThresholdGame.useBoard;

export function ThresholdGameProvider({
  children,
  gameId = THRESHOLD_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ThresholdLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<ThresholdState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: ThresholdMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'done') {
          failAction('The dial has already closed on its answer — press ↵ for the next level.');
        } else if (result.reason === 'noProbe') {
          failAction('Nothing has been checked yet — press m to put the dial on the midpoint.');
        } else if (result.reason === 'alreadyDialled') {
          failAction(
            `The dial is already at ${result.probe?.mid} and the check has run — commit to a half with ↵ or - before turning it again.`,
          );
        } else if (result.reason === 'wrongHalf' && result.probe) {
          const { mid, produced, feasible } = result.probe;
          if (level.mode === 'capacity') {
            failAction(
              feasible
                ? `A capacity of ${mid} ships everything in ${countLabel(produced, 'day')}, inside the ${level.budget}-day budget — so ${mid} works and nothing above it can be the smallest that does. Keep the lower half with ↵.`
                : `A capacity of ${mid} needs ${countLabel(produced, 'day')}, over the ${level.budget}-day budget, and every smaller truck needs at least as many — so nothing at or below ${mid} can work. Keep the upper half with -.`,
            );
          } else {
            failAction(
              feasible
                ? `Cutting at ${mid} already yields ${countLabel(produced, 'piece')}, and any shorter cut yields at least as many — the lower half all works, so none of it beats ${mid}. Keep the upper half with -.`
                : `Cutting at ${mid} yields only ${countLabel(produced, 'piece')} against a target of ${level.budget}, and cutting longer never yields more — so nothing at or above ${mid} can work. Keep the lower half with ↵.`,
            );
          }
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
          `Settled on ${result.state.answer}: ${countLabel(
            result.state.history.length,
            'probe',
          )} closed a window ${countLabel(level.hi - level.lo + 1, 'value')} wide.`,
        );
        return;
      }
      if (result.kind === 'dial') {
        setMessage(
          `Dial at ${result.probe.mid} — ${checkSummary(level, result.probe)}. Which half can still hold the answer?`,
        );
      } else {
        setMessage(
          `Window is now ${result.state.lo}–${result.state.hi}, ${countLabel(
            windowWidth(result.state),
            'value',
          )} left. Dial the middle of it with m.`,
        );
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const keep = useCallback((half: ThresholdHalf) => step({ kind: 'keep', half }), [step]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      // `l` and `u` are plain-letter aliases for the two verdict keys: `-` is
      // one keystroke on a US layout but not on every one, and no gameplay data
      // in this game is a letter, so the letters are free to take.
      switch (key) {
        case 'm':
          step({ kind: 'dial' });
          break;
        case 'Enter':
        case ' ':
        case 'l':
          keep('lower');
          break;
        case '-':
        case 'u':
          keep('upper');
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
    [complete, handleCompleteKey, keep, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<ThresholdGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      nextMid: state.probe !== null || state.done ? null : dialMid(level.mode, state.lo, state.hi),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <ThresholdGame.Provider value={value}>{children}</ThresholdGame.Provider>;
}
