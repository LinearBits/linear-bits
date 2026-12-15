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
import {
  LEVELS,
  applyMove,
  createState,
  currentOp,
  isComplete,
  type DigitOp,
  type DigitsLevel,
  type DigitsMove,
  type DigitsState,
} from './engine/digits';

export const DIGITS_GAME_ID = 'digit-math';

export type DigitsGameContextValue = DojoGameContextValue<
  DigitsLevel,
  {
    state: DigitsState;
    op: DigitOp | null;
  }
>;

const DigitsGame = createDojoGameContext<DigitsGameContextValue>(
  'useDigitsGame',
  'DigitsGameProvider',
);

export const useDigitsGame = DigitsGame.useGame;
export const useDigitsBoard = DigitsGame.useBoard;

export function DigitsGameProvider({
  children,
  gameId = DIGITS_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<DigitsLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<DigitsState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: DigitsMove) => {
      const op = currentOp(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'wrongPeel') {
          failAction(
            `The mill takes n mod 10 — claim the ones digit of ${result.remaining}, then the division drops it.`,
          );
        } else if (result.reason === 'wrongSum') {
          failAction(
            `Same peel here: take ${result.remaining} mod 10 and fold that ones digit into the running total.`,
          );
        } else if (result.reason === 'wrongColumn') {
          failAction(
            `This column grinds ${result.colA} + ${result.colB}${result.hadCarry ? ' + the carry' : ''} and keeps only the ones digit — any ten goes to the lamp.`,
          );
        } else if (result.reason === 'wrongCarry') {
          failAction(
            'Every column is ground — all that is left is the lit carry lamp, so write the digit it holds.',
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
          'Every number milled — mod 10 and divide by 10 ran the whole show, with a carry riding along for the addition.',
        );
        return;
      }
      if (result.settled) {
        const value = result.state.results[result.state.results.length - 1]!.value;
        if (op?.kind === 'reverse') {
          setMessage(`${op.n} reversed to ${value} — n hit zero, so the loop stopped itself.`);
        } else if (op?.kind === 'sum') {
          setMessage(`Digits of ${op.n} folded to ${value} — same peel, different fold.`);
        } else if (op?.kind === 'add') {
          setMessage(`${op.a} + ${op.b} settled at ${value} — every column ground once.`);
        }
      } else if (op?.kind === 'reverse') {
        setMessage(
          'Mod 10 claimed the digit, the division dropped it — the mill turns once per digit.',
        );
      } else if (op?.kind === 'sum') {
        setMessage(
          'Peeled and folded into the total — the same two lines, pointed at a new answer.',
        );
      } else {
        setMessage(
          result.carryOut
            ? 'Column ground — the ten spills over and the carry lamp lights.'
            : 'Column ground — nothing spills, the carry lamp stays dark.',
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
      // Every digit belongs to the numbers being ground — typing 3 must claim a
      // digit, never trigger a control — so the controls live on keys the mill
      // cannot consume.
      if (/^[0-9]$/.test(key)) {
        step({ kind: 'digit', digit: Number(key) });
      } else {
        switch (key) {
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
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<DigitsGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      op: currentOp(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <DigitsGame.Provider value={value}>{children}</DigitsGame.Provider>;
}
