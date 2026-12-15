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
  createState,
  isComplete,
  keeperCount,
  phaseOf,
  startPointer,
  type CompactLevel,
  type CompactMove,
  type CompactPhase,
  type CompactState,
} from './engine/compact';

export const COMPACT_GAME_ID = 'read-write';

export type ReadWriteGameContextValue = DojoGameContextValue<
  CompactLevel,
  {
    state: CompactState;
    phase: CompactPhase;
    /** Where w and r started: slot 1 on a dedupe row, whose slot 0 is kept for free. */
    start: number;
    /** How many values the problem keeps — where the fill starts on a move-zeroes row. */
    keepers: number;
    /** Writes made so far on this level: keeps plus fill zeros. */
    writes: number;
  }
>;

const ReadWriteGame = createDojoGameContext<ReadWriteGameContextValue>(
  'useReadWriteGame',
  'ReadWriteGameProvider',
);

export const useReadWriteGame = ReadWriteGame.useGame;
export const useReadWriteBoard = ReadWriteGame.useBoard;

/** A slot range in the copy: one slot reads as itself, not as "3..3". */
function slots(lo: number, hi: number): string {
  return lo === hi ? `slot ${lo}` : `slots ${lo}..${hi}`;
}

export function ReadWriteGameProvider({
  children,
  gameId = COMPACT_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<CompactLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<CompactState>(levelId, () => createState(level));
  const start = useMemo(() => startPointer(level), [level]);
  const keepers = useMemo(() => keeperCount(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: CompactMove) => {
      const result = applyMove(level, state, move);
      const n = state.row.length;
      const zeros = level.mode === 'zeros';
      if (!result.ok) {
        const { value, prev } = result;
        if (result.reason === 'done') {
          failAction('The row is compacted — ↵ takes the next level.');
        } else if (result.reason === 'scanOver') {
          failAction(
            zeros
              ? `r has read all ${n} slots — there is nothing left to keep or skip. Fill zeros from w = ${state.w} with z.`
              : `r has read all ${n} slots — there is nothing left to keep or skip. Return k = w = ${state.w} with ↵.`,
          );
        } else if (result.reason === 'notKeeper') {
          failAction(
            zeros
              ? `nums[${state.r}] is 0 — writing it at slot ${state.w} would put a zero inside the kept prefix, ahead of non-zeros still to come. The recipe only writes when v ≠ 0: skip it.`
              : `nums[${state.r}] = ${value} equals nums[${state.r - 1}] = ${prev} — a repeat. Writing it at slot ${state.w} would put ${value} in the distinct prefix twice: skip it.`,
          );
        } else if (result.reason === 'keeper') {
          failAction(
            zeros
              ? `nums[${state.r}] = ${value} is not 0${value! < 0 ? ' — negatives are keepers too' : ''}. Skipping it would lose ${value}: r never comes back, and the fill would cover its slot with a zero. Keep it at w = ${state.w}.`
              : `nums[${state.r}] = ${value} differs from nums[${state.r - 1}] = ${prev} — in a sorted row that is a value not seen yet. Skipping it would drop ${value} from the answer: keep it at w = ${state.w}.`,
          );
        } else if (result.reason === 'scanOpen') {
          failAction(
            zeros
              ? `r is still on slot ${state.r} with ${countLabel(n - state.r, 'slot')} unread — zero-filling now would bury keepers not yet written, like nums[${state.r}] = ${value}. Finish the scan first.`
              : `r is still on slot ${state.r} with ${countLabel(n - state.r, 'slot')} unread — returning k = ${state.w} now would miss every new value past r. Finish the scan first.`,
          );
        } else if (result.reason === 'noFill') {
          failAction(
            'Remove duplicates never fills the tail — whatever sits past slot k − 1 does not matter, and the loop never spends a write on it.',
          );
        } else if (result.reason === 'noReturn') {
          failAction(
            state.r < n
              ? 'Move zeroes returns nothing — the row itself is the answer. Keep reading: classify nums[r].'
              : `Move zeroes returns nothing — the row itself is the answer. Fill zeros from w = ${state.w} instead.`,
          );
        }
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);

      if (isComplete(next)) {
        const writes = next.w - start;
        finishLevel(
          spent,
          zeros
            ? `Zeros moved in place: ${countLabel(keepers, 'non-zero')} kept in order, ${countLabel(n - keepers, 'zero')} filled behind them — ${countLabel(writes, 'write')}, ${countLabel(spent, 'action')} against par ${level.par}.`
            : `Returned k = ${next.k}: ${countLabel(next.k ?? 0, 'distinct value')} in ${slots(0, (next.k ?? 1) - 1)}, written in place — ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      const scanOver = next.r >= n;
      if (result.kind === 'keep') {
        const from = state.r;
        const to = result.wrote!;
        const head =
          from === to
            ? `${result.read} is a keeper — written onto its own slot ${to}: w and r stand together, so it is a self-copy.`
            : `${result.read} is a keeper — copied from slot ${from} down to slot ${to}.`;
        setMessage(
          scanOver
            ? `${head} r has read every slot: ${countLabel(next.w, zeros ? 'non-zero' : 'distinct value')} in ${slots(0, next.w - 1)}. ${zeros ? `Fill zeros from w = ${next.w}.` : `Return k = w = ${next.w}.`}`
            : `${head} w = ${next.w}, r = ${next.r}.`,
        );
      } else if (result.kind === 'skip') {
        const head = zeros
          ? `Skipped the 0 at slot ${state.r} — r moves on, w waits at ${next.w} for the next keeper.`
          : `Skipped ${result.read} at slot ${state.r} — it repeats nums[${state.r - 1}]; w waits at ${next.w}.`;
        setMessage(
          scanOver
            ? `${head} r has read every slot: ${countLabel(next.w, zeros ? 'non-zero' : 'distinct value')} in ${slots(0, next.w - 1)}. ${zeros ? `Fill zeros from w = ${next.w}.` : `Return k = w = ${next.w}; ${slots(next.w, n - 1)} do not matter.`}`
            : head,
        );
      } else {
        setMessage(`nums[${result.wrote}] = 0 — ${countLabel(n - next.w, 'slot')} left to fill.`);
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      keepers,
      level,
      setActions,
      setError,
      setMessage,
      setState,
      start,
      state,
    ],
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
        case 'k':
          step({ kind: 'keep' });
          break;
        case 's':
          step({ kind: 'skip' });
          break;
        case 'z':
          step({ kind: 'fill' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'return' });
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

  const value = useMemo<ReadWriteGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      phase: phaseOf(level, state),
      start,
      keepers,
      writes: state.w - start,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, start, keepers, resetLevel, handleKey],
  );

  return <ReadWriteGame.Provider value={value}>{children}</ReadWriteGame.Provider>;
}
