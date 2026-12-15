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
import { playDojoTone, playDojoClick } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  canPush,
  createState,
  inputDone,
  mustPop,
  needsSweep,
  popResolve,
  pushNext,
  sweepOne,
  type SkylineLevel,
  type SkylineState,
} from './engine/skyline';

export const MONO_STACK_GAME_ID = 'mono-stack';

const SWEEP_STEP_MS = 380;

/** Answer badge text for a bar, respecting the daily-temperatures theme. */
export function answerLabel(level: SkylineLevel, index: number, answer: number | 'none'): string {
  if (level.theme === 'days') {
    return answer === 'none' ? '0d' : `${answer - index}d`;
  }
  return answer === 'none' ? 'none' : `→${level.heights[answer]}`;
}

export type SkylineGameContextValue = DojoGameContextValue<
  SkylineLevel,
  {
    state: SkylineState;
    sweeping: boolean;
    canPushNow: boolean;
    mustPopNow: boolean;
  }
>;

const SkylineGame = createDojoGameContext<SkylineGameContextValue>(
  'useSkylineGame',
  'SkylineGameProvider',
);

export const useSkylineGame = SkylineGame.useGame;
export const useSkylineBoard = SkylineGame.useBoard;

export function SkylineGameProvider({
  children,
  gameId = MONO_STACK_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SkylineLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<SkylineState>(levelId, () => createState(level));
  // Level-scoped: a sweep still running when the level changed completed the
  // destination level with zero moves.
  const [sweeping, setSweeping] = useLevelScopedState(levelId, () => false);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
    setSweeping(false);
  }, [level, resetShell, setState, setSweeping]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const heights = level.heights;

  // End sweep: once every bar is pushed, the waiting stack drains to 'none'
  // one chip at a time, then the level completes. Not player actions.
  useEffect(() => {
    if (!sweeping || complete) return;
    if (!needsSweep(state)) {
      setSweeping(false);
      finishLevel(actions, undefined);
      return;
    }
    const timer = setTimeout(() => {
      const swept = sweepOne(state);
      if (!swept) return;
      playDojoTone(actions + (heights.length - swept.state.stack.length));
      setState(swept.state);
      setMessage(
        level.theme === 'days'
          ? `No warmer day ever comes for the ${heights[swept.resolved]}° day — sweep marks it 0d.`
          : `No taller bar ever came for the ${heights[swept.resolved]}-bar — its next greater is “none”.`,
      );
    }, SWEEP_STEP_MS);
    return () => clearTimeout(timer);
  }, [
    sweeping,
    complete,
    state,
    actions,
    level,
    heights,
    finishLevel,
    setMessage,
    setState,
    setSweeping,
  ]);

  const popTop = useCallback(() => {
    if (inputDone(state)) return;
    const incoming = heights[state.next]!;
    const result = popResolve(state);
    if (!result.ok) {
      if (result.reason === 'empty') {
        failAction(
          `The stack is empty — no bar is waiting. Push the incoming ${incoming}-bar with Enter.`,
        );
      } else {
        const topH = heights[result.top!]!;
        failAction(
          `${topH} ≥ ${incoming} — the top hasn't met anything taller. It keeps waiting; push the ${incoming}-bar with Enter.`,
        );
      }
      return;
    }
    const spent = actions + 1;
    setActions(spent);
    setState(result.state);
    setError(false);
    playDojoClick();
    setMessage(
      level.theme === 'days'
        ? `Pop! Day ${result.resolved + 1} (${heights[result.resolved]}°) finds its warmer day after ${result.by - result.resolved}d.`
        : `Pop! The ${heights[result.resolved]}-bar meets its next greater: the incoming ${incoming}-bar.`,
    );
  }, [
    actions,
    failAction,
    heights,
    level.theme,
    setActions,
    setError,
    setMessage,
    setState,
    state,
  ]);

  const pushIncoming = useCallback(() => {
    if (inputDone(state)) return;
    const incoming = heights[state.next]!;
    const result = pushNext(state);
    if (!result.ok) {
      const topH = heights[result.top!]!;
      failAction(
        `The ${topH}-bar is still waiting and you're taller (${incoming} > ${topH}) — pop it first with p; that's its answer.`,
      );
      return;
    }
    const spent = actions + 1;
    setActions(spent);
    setState(result.state);
    setError(false);
    playDojoTone(spent - 1);
    if (result.wasLast) {
      setSweeping(true);
      setMessage('All bars pushed — sweeping the waiting stack…');
    } else {
      setMessage(`Pushed the ${incoming}-bar — the stack stays decreasing, bottom to top.`);
    }
  }, [
    actions,
    failAction,
    heights,
    setActions,
    setError,
    setMessage,
    setState,
    state,
    setSweeping,
  ]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (sweeping) {
        if (key === 'r' || key === 'Escape') {
          resetLevel();
          return true;
        }
        // The sweep is automatic — swallow game keys so nothing misfires.
        return key === 'p' || key === 'Enter' || key === ' ';
      }

      let handled = true;
      switch (key) {
        case 'p':
          popTop();
          break;
        case 'Enter':
        case ' ':
          pushIncoming();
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
    [
      complete,
      handleCompleteKey,
      popTop,
      pushIncoming,
      resetLevel,
      setShowIntro,
      stepLevel,
      sweeping,
    ],
  );

  const mustPopNow = mustPop(state);
  const canPushNow = canPush(state);

  const value = useMemo<SkylineGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      sweeping,
      canPushNow,
      mustPopNow,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, sweeping, canPushNow, mustPopNow, resetLevel, handleKey],
  );

  return <SkylineGame.Provider value={value}>{children}</SkylineGame.Provider>;
}
