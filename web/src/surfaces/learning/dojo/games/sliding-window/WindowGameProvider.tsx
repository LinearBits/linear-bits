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
import { playDojoMelody, playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  applyMove,
  chipLabel,
  createState,
  isDone,
  isValidWindow,
  meterValue,
  type WindowLevel,
  type WindowMove,
  type WindowState,
} from './engine/window';
import { countLabel } from '@/lib/utils/plural';

export const WINDOW_GAME_ID = 'sliding-window';

export type WindowGameContextValue = DojoGameContextValue<
  WindowLevel,
  {
    state: WindowState;
    meter: number;
    valid: boolean;
  }
>;

const WindowGame = createDojoGameContext<WindowGameContextValue>(
  'useWindowGame',
  'WindowGameProvider',
);

export const useWindowGame = WindowGame.useGame;
export const useWindowBoard = WindowGame.useBoard;

export function WindowGameProvider({
  children,
  gameId = WINDOW_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<WindowLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<WindowState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const meter = meterValue(state);
  const valid = isValidWindow(state);

  const attemptMove = useCallback(
    (move: WindowMove) => {
      const result = applyMove(state, move);
      if (!result.ok) {
        const kinds = `${countLabel(meter, 'kind')}`;
        if (result.forced === 'done') {
          failAction('R already sits on the last chip — the pass is over.');
        } else if (level.mode === 'fixed-max-sum') {
          failAction(
            move === 'grow'
              ? `The window already holds ${level.target} chips; drop the left chip with h before adding another.`
              : `The window needs ${level.target} chips before it can be scored; grow with l.`,
          );
        } else if (level.mode === 'min-sum') {
          failAction(
            move === 'grow'
              ? `sum ${meter} ≥ ${level.target} — it qualifies; shrink with h to hunt something shorter.`
              : `sum ${meter} < ${level.target} — it can't qualify yet; grow with l to pull in more.`,
          );
        } else {
          failAction(
            move === 'grow'
              ? `${kinds} > ${level.target} — one kind too many; shrink with h until a kind drops out.`
              : `${kinds} ≤ ${level.target} — the basket is legal; grow with l to stretch it.`,
          );
        }
        return;
      }

      const next = result.state;
      const spent = actions + 1;
      setActions(spent);
      setState(next);
      setError(false);

      const nextMeter = meterValue(next);
      const chipIdx = move === 'grow' ? next.r : next.l - 1;
      const chip = chipLabel(level, level.values[chipIdx]!);
      const reading =
        level.mode === 'fixed-max-sum'
          ? `sum ${nextMeter} in ${next.r - next.l + 1}/${level.target} chips`
          : level.mode === 'min-sum'
            ? `sum ${nextMeter} vs ${level.target}`
            : `${countLabel(nextMeter, 'kind')} vs limit ${level.target}`;
      let msg =
        move === 'grow'
          ? `Grew — pulled in ${chip}; ${reading}.`
          : `Shrank — dropped ${chip}; ${reading}.`;
      if (result.improved && next.best) {
        msg +=
          level.mode === 'fixed-max-sum'
            ? ` New best: sum ${next.best.sum}!`
            : ` New best: length ${next.best.len}!`;
        playDojoMelody([spent - 1, spent + 3]);
      } else {
        playDojoTone(spent - 1);
      }

      if (isDone(next)) {
        const best = next.best;
        finishLevel(
          spent,
          best
            ? level.mode === 'fixed-max-sum'
              ? `R reached the end — best window: chips ${best.l}–${best.r}, sum ${best.sum}.`
              : `R walked off the end — best window: chips ${best.l}–${best.r}, length ${best.len}.`
            : 'R walked off the end — the pass is over.',
        );
        return;
      }
      setMessage(msg);
    },
    [
      actions,
      failAction,
      finishLevel,
      level,
      meter,
      setActions,
      setError,
      setMessage,
      setState,
      state,
    ],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      switch (key) {
        case 'l':
        case 'ArrowRight':
          attemptMove('grow');
          break;
        case 'h':
        case 'ArrowLeft':
          attemptMove('shrink');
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
      if (handled) setShowIntro(false);
      return handled;
    },
    [attemptMove, complete, handleCompleteKey, resetLevel, setShowIntro, stepLevel],
  );

  const value = useMemo<WindowGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      meter,
      valid,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, meter, valid, resetLevel, handleKey],
  );

  return <WindowGame.Provider value={value}>{children}</WindowGame.Provider>;
}
