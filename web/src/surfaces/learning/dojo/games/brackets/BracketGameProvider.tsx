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
  incoming,
  isBroken,
  isComplete,
  partnerOf,
  topToken,
  type BracketLevel,
  type BracketMove,
  type BracketState,
  type Closer,
} from './engine/brackets';

export const BRACKETS_GAME_ID = 'brackets';

export type BracketGameContextValue = DojoGameContextValue<
  BracketLevel,
  {
    state: BracketState;
    token: ReturnType<typeof incoming>;
    top: ReturnType<typeof topToken>;
    broken: boolean;
  }
>;

const BracketGame = createDojoGameContext<BracketGameContextValue>(
  'useBracketGame',
  'BracketGameProvider',
);

export const useBracketGame = BracketGame.useGame;
export const useBracketBoard = BracketGame.useBoard;

export function BracketGameProvider({
  children,
  gameId = BRACKETS_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<BracketLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<BracketState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: BracketMove) => {
      const token = incoming(level, state);
      const top = topToken(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'inputDone') {
          failAction(
            `The string is spent but ${top} never closed — a leftover opener means the string is invalid; declare it with x.`,
          );
        } else if (result.reason === 'notOpener') {
          failAction(`${token} is a closer — it pops a match, it never pushes.`);
        } else if (result.reason === 'notCloser') {
          failAction(`${token} is an opener — push it with p; there is nothing to close yet.`);
        } else if (result.reason === 'emptyStack') {
          failAction(
            `${token} closes nothing — the stack is empty, so this string is already invalid. Declare it with x.`,
          );
        } else if (result.reason === 'mismatch') {
          failAction(
            `${token} cannot close ${result.top} — a closer may only match the top, and the top was opened last. The string is invalid: x.`,
          );
        } else if (result.reason === 'stillLegal') {
          failAction(
            `Nothing is broken yet — ${token ? `${token} still has a legal move` : 'the scan is not finished'}. Keep scanning.`,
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
          result.state.verdict === 'valid'
            ? 'Every bracket closed in the right order — the string is valid.'
            : 'Called it: the string can never be balanced from here.',
        );
        return;
      }
      if (result.kind === 'push') {
        setMessage(`Pushed ${token} — it is now the only bracket a closer may match.`);
      } else {
        setMessage(`${token} closed ${partnerOf(token as Closer)} — popped and matched.`);
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      switch (key) {
        case 'p':
          step('push');
          break;
        case 'o':
          step('pop');
          break;
        case 'x':
          step('declareInvalid');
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
    [complete, handleCompleteKey, resetLevel, setShowIntro, step, stepLevel],
  );

  const value = useMemo<BracketGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      token: incoming(level, state),
      top: topToken(level, state),
      broken: isBroken(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <BracketGame.Provider value={value}>{children}</BracketGame.Provider>;
}
