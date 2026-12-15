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
  earliestUnplaced,
  isComplete,
  nextInterval,
  spanLength,
  type FuseInterval,
  type FuseLevel,
  type FuseMove,
  type FuseState,
} from './engine/fuse';

export const FUSE_GAME_ID = 'interval-merge';

export function fmt(iv: FuseInterval): string {
  return `[${iv.start}, ${iv.end}]`;
}

export type FuseGameContextValue = DojoGameContextValue<
  FuseLevel,
  {
    state: FuseState;
    /** The bar the sweep judges next, or null once the row is consumed. */
    next: FuseInterval | null;
    /** Sort: the earliest start still standing, or null outside the sort. */
    earliest: number | null;
  }
>;

const FuseGame = createDojoGameContext<FuseGameContextValue>(
  'useFuseGame',
  'IntervalMergeGameProvider',
);

export const useFuseGame = FuseGame.useGame;
export const useFuseBoard = FuseGame.useBoard;

export function IntervalMergeGameProvider({
  children,
  gameId = FUSE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<FuseLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<FuseState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: FuseMove) => {
      const result = applyMove(level, state, move);
      const mode = level.mode;
      if (!result.ok) {
        const { reason, value, other } = result;
        if (reason === 'notSorting') {
          failAction(
            mode === 'insert'
              ? 'This row arrives sorted and disjoint, so there is nothing to place. c copies an untouched bar, e absorbs an overlapper, m stamps the new interval.'
              : state.owed
                ? `The row is already in start order — there is no bar to place, and the group ${fmt(state.tray[state.tray.length - 1]!)} you just stamped still needs its tally: press s.`
                : mode === 'coverage'
                  ? `The row is already in start order — there is no bar to place. ${state.current === null ? 's counts the group just stamped.' : 'e stretches the open range, m stamps it, s counts a stamped group.'}`
                  : 'The row is already in start order — there is no bar to place. e stretches the open bar, m stamps it.',
          );
        } else if (reason === 'noSuchBar') {
          failAction(
            `There is no bar ${value} — this row has ${countLabel(other!, 'bar')}, so press 1-${other}.`,
          );
        } else if (reason === 'alreadyPlaced') {
          failAction(
            `Bar ${value} is already in its slot — the earliest unplaced start is ${earliestUnplaced(level, state)}; press that bar's number.`,
          );
        } else if (reason === 'notEarliest') {
          failAction(
            `A bar starting at ${value} is not next: the earliest unplaced start is ${other}. Sort by start — press that bar's number.`,
          );
        } else if (reason === 'sorting') {
          failAction(
            'The row is still jumbled, and the sweep only works on a start-sorted row. Place the bar with the earliest start first (its number key).',
          );
        } else if (reason === 'owed') {
          const last = state.tray[state.tray.length - 1]!;
          failAction(
            `The group ${fmt(last)} you just stamped is not counted yet — add its ${countLabel(spanLength(last), 'integer')} with s before the sweep moves on.`,
          );
        } else if (reason === 'gap') {
          failAction(
            mode === 'insert'
              ? `The next bar begins at ${value}, after the new interval ends at ${other} — nothing more overlaps it. Stamp the new interval with m.`
              : mode === 'coverage'
                ? `The next range begins at ${value}, more than one past the open end ${other} — that leaves a hole, so it is a new group. Stamp the open range with m.`
                : `The next bar begins at ${value}, past the open end ${other} — there is a gap, nothing fuses. Stamp the open bar with m.`,
          );
        } else if (reason === 'overlap') {
          failAction(
            mode === 'insert'
              ? `The next bar begins at ${value}, at or before the new interval's end ${other} — it overlaps, so absorb it with e before stamping.`
              : mode === 'coverage'
                ? `The next range begins at ${value}, no more than one past the open end ${other} — no hole between them, so it fuses on. Extend with e.`
                : `The next bar begins at ${value}, at or inside the open end ${other} — it fuses on. Extend with e, then stamp.`,
          );
        } else if (reason === 'rowEmpty') {
          failAction(
            mode === 'insert'
              ? 'The row is consumed — stamp the new interval with m.'
              : 'Every bar is consumed — stamp the open one with m.',
          );
        } else if (reason === 'notCoverage') {
          failAction(
            'Nothing to count here — s tallies a stamped group only when the task is counting covered integers.',
          );
        } else if (reason === 'nothingOwed') {
          failAction('No group is waiting to be counted — stamp one with m first.');
        } else if (reason === 'notInsert') {
          failAction(
            'Copy-through is an insert move — on this row every bar either fuses onto the open one (e) or ends it (m).',
          );
        } else if (reason === 'beforeFresh') {
          failAction(
            `That bar ends at ${value}, before the new interval starts at ${other} — it is untouched by the insert. Copy it through with c.`,
          );
        } else if (reason === 'afterFresh') {
          failAction(
            `That bar begins at ${value}, after the new interval ends at ${other} — stamp the new interval first with m, then copy the rest.`,
          );
        } else if (reason === 'overlapsFresh') {
          failAction(
            `That bar overlaps the new interval — it begins at ${value} and the new one reaches ${other}. Absorb it with e; only untouched bars are copied.`,
          );
        } else if (reason === 'freshStamped') {
          failAction(
            'The new interval is already on the tray — every bar left is untouched, so copy it through with c.',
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
        finishLevel(
          spent,
          mode === 'coverage'
            ? `${countLabel(next.total, 'integer')} covered across ${countLabel(next.tray.length, 'group')} for ${countLabel(spent, 'action')} against par ${level.par}.`
            : mode === 'insert'
              ? `Inserted in one pass: ${next.tray.map(fmt).join(' ')} for ${countLabel(spent, 'action')} against par ${level.par}.`
              : `${countLabel(level.intervals.length, 'bar')} fused into ${countLabel(next.tray.length, 'group')} for ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      if (result.kind === 'place') {
        if (next.phase === 'sweep') {
          setMessage(
            `Row sorted by start — ${fmt(next.current!)} is open. e stretches it onto the next bar, m stamps it.`,
          );
        } else {
          setMessage(
            `Slot ${next.placed.length} filled — the earliest start still standing is ${earliestUnplaced(level, next)}.`,
          );
        }
      } else if (result.kind === 'extend') {
        const absorbed = result.absorbed!;
        const open = next.current!;
        setMessage(
          mode === 'insert'
            ? `Absorbed ${fmt(absorbed)} — the new interval is now ${fmt(open)}.`
            : absorbed.end <= state.current!.end
              ? `Absorbed ${fmt(absorbed)} — its end sat inside the open one, so the open bar holds at ${fmt(open)}.`
              : `Absorbed ${fmt(absorbed)} — the open bar is now ${fmt(open)}.`,
        );
      } else if (result.kind === 'emit') {
        const stamped = result.stamped!;
        setMessage(
          mode === 'coverage'
            ? `Stamped ${fmt(stamped)} — count its ${countLabel(spanLength(stamped), 'integer')} with s.`
            : mode === 'insert'
              ? `New interval stamped at ${fmt(stamped)} — everything left is copied through with c.`
              : `Stamped ${fmt(stamped)} — ${fmt(next.current!)} is open now.`,
        );
      } else if (result.kind === 'copy') {
        setMessage(
          next.stamped
            ? `${fmt(result.stamped!)} copied through after the new interval.`
            : `${fmt(result.stamped!)} copied through — it ends before the new interval begins.`,
        );
      } else {
        setMessage(
          next.current === null
            ? `+${result.added} — ${countLabel(next.total, 'integer')} so far, and the row is consumed.`
            : `+${result.added} — ${countLabel(next.total, 'integer')} so far; ${fmt(next.current)} is open.`,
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
      if (key.length === 1 && key >= '1' && key <= '9') {
        step({ kind: 'place', index: Number(key) - 1 });
      } else {
        switch (key) {
          case 'e':
            step({ kind: 'extend' });
            break;
          case 'm':
            step({ kind: 'emit' });
            break;
          case 'c':
            step({ kind: 'copy' });
            break;
          case 's':
            step({ kind: 'sum' });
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
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<FuseGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      next: nextInterval(level, state),
      earliest: state.phase === 'sort' ? earliestUnplaced(level, state) : null,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <FuseGame.Provider value={value}>{children}</FuseGame.Provider>;
}
