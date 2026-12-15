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
  phaseOf,
  rowCount,
  topValue,
  type ValleyLevel,
  type ValleyMove,
  type ValleyPhase,
  type ValleyState,
} from './engine/valley';

export const VALLEY_GAME_ID = 'histogram';

export type HistogramGameContextValue = DojoGameContextValue<
  ValleyLevel,
  {
    state: ValleyState;
    phase: ValleyPhase;
    /** How many rows this level walks (1 for a plain histogram or the chunk array). */
    rows: number;
    /** The bar height or chunk max on top of the stack, or null when it is empty. */
    top: number | null;
    /** The incoming bar's height or value, or null once every bar is in. */
    incoming: number | null;
  }
>;

const HistogramGame = createDojoGameContext<HistogramGameContextValue>(
  'useHistogramGame',
  'HistogramGameProvider',
);

export const useHistogramGame = HistogramGame.useGame;
export const useHistogramBoard = HistogramGame.useBoard;

/** The stack as the board reads it: heights in area mode, chunk maxima in chunk mode. */
function stackReading(level: ValleyLevel, state: ValleyState): string {
  const values =
    level.mode === 'area' ? state.stack.map((index) => state.heights[index]!) : state.stack;
  return values.length === 0 ? 'empty' : values.join(' ≤ ');
}

export function HistogramGameProvider({
  children,
  gameId = VALLEY_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ValleyLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<ValleyState>(levelId, () => createState(level));
  const rows = useMemo(() => rowCount(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: ValleyMove) => {
      const result = applyMove(level, state, move);
      const area = level.mode === 'area';
      const barNo = state.next + 1;
      if (!result.ok) {
        const top = result.top;
        const incoming = result.incoming;
        if (result.reason === 'allPushed') {
          failAction(
            `Every bar is in — the row's end closes the ${top} still on top of the stack. Flush it with f.`,
          );
        } else if (result.reason === 'mustPop') {
          failAction(
            area
              ? `The top bar (${top}) is taller than the incoming ${incoming} — it can never widen past here. Pop it with o before you push.`
              : `${incoming} is smaller than the chunk max ${top} on top, so it cannot open a chunk of its own. Merge with o first.`,
          );
        } else if (result.reason === 'stackEmpty') {
          failAction(
            state.next >= state.heights.length
              ? 'The stack is already empty — nothing is left to flush.'
              : area
                ? `Nothing to pop — the stack is empty. Push bar ${barNo} (${incoming}) with p.`
                : `No chunk to merge into — push ${incoming} as its own chunk with p.`,
          );
        } else if (result.reason === 'topNotTaller') {
          failAction(
            area
              ? `The top (${top}) is not taller than the incoming ${incoming} — it may still widen, so it stays. Push with p.`
              : state.carry !== null
                ? `The chunk max ${top} is not larger than ${incoming} — the merge stops here. Push the carried ${state.carry} with p.`
                : `The chunk max ${top} is not larger than ${incoming}, so ${incoming} opens its own chunk. Push it with p.`,
          );
        } else if (result.reason === 'notFlushing') {
          failAction(
            area
              ? `Bar ${barNo} (${incoming}) is still incoming — the flush waits until every bar is pushed. Use p or o.`
              : 'Chunks have no flush — the last push ends the pass. Use p or o.',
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
          area
            ? `Largest rectangle ${next.best} for ${countLabel(spent, 'action')} against par ${level.par} — ${countLabel(next.settled, 'rectangle')} settled, every bar pushed once and popped once.`
            : `${countLabel(next.stack.length, 'chunk')} — the stack's height is the answer — for ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      if (result.kind === 'push') {
        if (!area) {
          setMessage(
            result.pushedCarry
              ? `Merged chunk pushed with max ${next.stack[next.stack.length - 1]} — ${countLabel(next.stack.length, 'chunk')} open.`
              : `${state.heights[state.next]} opens chunk ${next.stack.length} — stack reads ${stackReading(level, next)}.`,
          );
        } else if (next.next >= next.heights.length) {
          setMessage(
            `Bar ${barNo} (${state.heights[state.next]}) pushed — every bar is in. The row's end closes the ${countLabel(next.stack.length, 'leftover')}: flush with f.`,
          );
        } else {
          setMessage(
            `Bar ${barNo} (${state.heights[state.next]}) pushed — stack reads ${stackReading(level, next)}.`,
          );
        }
      } else if (result.kind === 'pop') {
        if (!area) {
          const top = topValue(state, 'chunks');
          setMessage(
            `${state.heights[state.next]} < ${top}: chunk max ${top} folds into the carry, which reads ${result.carried}.`,
          );
        } else {
          const rect = result.rect!;
          setMessage(
            `Popped ${rect.height}: ${rect.height} × ${rect.right - rect.left + 1} = ${rect.area}${rect.area > state.best ? ' — new best' : ''}.`,
          );
        }
      } else {
        // A flush settles a rectangle even when it is the one that turns the
        // row over — and on some matrices that last flush IS the best area, so
        // the settle is always reported and the row note only appended to it.
        const rect = result.rect!;
        const settled = `Row's end closes ${rect.height}: ${rect.height} × ${rect.right - rect.left + 1} = ${rect.area}${rect.area > state.best ? ' — new best' : ''}.`;
        setMessage(
          result.rowAdvanced
            ? `${settled} Row ${state.row + 1} done — row ${next.row + 1} heights rebuilt: ${next.heights.join(', ')} (a one stacks on the height above, a zero resets).`
            : settled,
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
        case 'p':
          step({ kind: 'push' });
          break;
        case 'o':
          step({ kind: 'pop' });
          break;
        case 'f':
          step({ kind: 'flush' });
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

  const value = useMemo<HistogramGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      phase: phaseOf(state),
      rows,
      top: topValue(state, level.mode),
      incoming: state.heights[state.next] ?? null,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, rows, resetLevel, handleKey],
  );

  return <HistogramGame.Provider value={value}>{children}</HistogramGame.Provider>;
}
