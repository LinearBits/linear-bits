import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoFanfare, playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  createDp,
  currentCell,
  fillValidity,
  stampInfinityValidity,
  traceback,
  type DpCell,
  type ForgeLevel,
  type Traceback,
} from './engine/forge';

export const FORGE_GAME_ID = 'dp-coins';

interface Flash {
  cell: number;
  seq: number;
}

export type ForgeGameContextValue = DojoGameContextValue<
  ForgeLevel,
  {
    dp: DpCell[];
    cursor: number;
    trace: Traceback | null;
    flash: Flash | null;
  }
>;

const ForgeGame = createDojoGameContext<ForgeGameContextValue>('useForgeGame', 'ForgeGameProvider');

export const useForgeGame = ForgeGame.useGame;
export const useForgeBoard = ForgeGame.useBoard;

export function ForgeGameProvider({
  children,
  gameId = FORGE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ForgeLevel> & { children: ReactNode }) {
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
    finishLevel: finishShell,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [dp, setDp] = useLevelScopedState<DpCell[]>(levelId, () => createDp(level));
  const [trace, setTrace] = useLevelScopedState<Traceback | null>(levelId, () => null);
  const [flash, setFlash] = useLevelScopedState<Flash | null>(levelId, () => null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashSeq = useRef(0);

  /** Pulse the referenced cell i − c so the player sees where the value came from. */
  const flashCell = useCallback(
    (cell: number) => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashSeq.current += 1;
      setFlash({ cell, seq: flashSeq.current });
      flashTimer.current = setTimeout(() => setFlash(null), 500);
    },
    [setFlash],
  );

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const resetLevel = useCallback(() => {
    resetShell();
    setDp(createDp(level));
    setTrace(null);
    setFlash(null);
  }, [level, resetShell, setDp, setFlash, setTrace]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const cursor = currentCell(dp);

  const finishLevel = useCallback(
    (finalDp: DpCell[], spent: number) => {
      const result = traceback(finalDp, level.coins, level.n);
      setTrace(result);
      if (result) {
        const multiset = [...result.coins].sort((a, b) => b - a);
        finishShell(
          spent,
          `dp[${level.n}] = ${finalDp[level.n]} — traced back: ${multiset.join('¢ + ')}¢ = ${level.n}¢.`,
          playDojoFanfare,
        );
      } else {
        finishShell(
          spent,
          `dp[${level.n}] = ∞ — no coin combination forges ${level.n}¢.`,
          playDojoFanfare,
        );
      }
    },
    [finishShell, level, setTrace],
  );

  const pressCoin = useCallback(
    (coin: number) => {
      if (cursor === -1) return;
      const i = cursor;
      if (coin <= i) flashCell(i - coin);
      const result = fillValidity(dp, i, coin, level.coins);
      if (!result.ok) {
        if (result.reason === 'doesntFit') {
          failAction(`${coin}¢ doesn't fit into ${i} — a coin can't exceed the amount it forges.`);
        } else if (result.reason === 'mustStamp') {
          failAction(
            `No coin reaches ${i}¢ — every reference is ∞ or doesn't fit. Stamp ∞ with x.`,
          );
        } else if (result.reason === 'unreachableRef') {
          failAction(
            `Via ${coin}¢: dp[${i - coin}] is ∞ — you can't forge from an unreachable past. Via ${result.best.coin}¢: 1+dp[${result.best.ref}]=${result.best.candidate}.`,
          );
        } else {
          failAction(
            `Via ${coin}¢: 1+dp[${result.chosen.ref}]=${result.chosen.candidate}. Via ${result.best.coin}¢: 1+dp[${result.best.ref}]=${result.best.candidate} — forge from the cheaper past.`,
          );
        }
        return;
      }
      const spent = actions + 1;
      const nextDp = dp.slice();
      nextDp[i] = result.value;
      setDp(nextDp);
      setActions(spent);
      setError(false);
      playDojoTone(spent - 1);
      setMessage(
        `dp[${i}] = 1 + dp[${result.ref}] = ${result.value} — forged via the ${coin}¢ coin.`,
      );
      if (i === level.n) finishLevel(nextDp, spent);
    },
    [
      actions,
      cursor,
      dp,
      failAction,
      finishLevel,
      flashCell,
      level,
      setActions,
      setError,
      setMessage,
      setDp,
    ],
  );

  const pressStamp = useCallback(() => {
    if (cursor === -1) return;
    const i = cursor;
    const result = stampInfinityValidity(dp, i, level.coins);
    if (!result.ok) {
      failAction(
        `dp[${i}] is reachable — via ${result.best.coin}¢: 1+dp[${result.best.ref}]=${result.best.candidate}. ∞ is only for cells no coin can reach.`,
      );
      return;
    }
    const spent = actions + 1;
    const nextDp = dp.slice();
    nextDp[i] = Infinity;
    setDp(nextDp);
    setActions(spent);
    setError(false);
    playDojoTone(spent - 1);
    setMessage(`dp[${i}] = ∞ — no combination of {${level.coins.join(', ')}} makes ${i}¢.`);
    if (i === level.n) finishLevel(nextDp, spent);
  }, [
    actions,
    cursor,
    dp,
    failAction,
    finishLevel,
    level,
    setActions,
    setError,
    setMessage,
    setDp,
  ]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      if (/^[1-9]$/.test(key) && level.coins.includes(Number(key))) {
        pressCoin(Number(key));
      } else {
        switch (key) {
          case 'x':
            pressStamp();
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
    [
      complete,
      handleCompleteKey,
      level.coins,
      pressCoin,
      pressStamp,
      resetLevel,
      setShowIntro,
      stepLevel,
    ],
  );

  const value = useMemo<ForgeGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      dp,
      cursor,
      trace,
      flash,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, dp, cursor, trace, flash, resetLevel, handleKey],
  );

  return <ForgeGame.Provider value={value}>{children}</ForgeGame.Provider>;
}
