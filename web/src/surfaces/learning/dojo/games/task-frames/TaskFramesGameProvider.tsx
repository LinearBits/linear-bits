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
  countBars,
  createState,
  frameLayout,
  frameSize,
  isComplete,
  phaseOf,
  type FrameLayout,
  type FramesBar,
  type FramesLevel,
  type FramesMove,
  type FramesPhase,
  type FramesState,
} from './engine/frames';

export const FRAMES_GAME_ID = 'task-frames';

export type TaskFramesGameContextValue = DojoGameContextValue<
  FramesLevel,
  {
    state: FramesState;
    /** The finished count pass: one bar per letter, in first-appearance order. */
    bars: readonly FramesBar[];
    phase: FramesPhase;
    /** The frame the registers draw right now, filled with the letters scanned so far. */
    layout: FrameLayout;
    /** The frame formula on the registers as they stand. */
    frame: number;
    len: number;
  }
>;

const TaskFramesGame = createDojoGameContext<TaskFramesGameContextValue>(
  'useTaskFramesGame',
  'TaskFramesGameProvider',
);

export const useTaskFramesGame = TaskFramesGame.useGame;
export const useTaskFramesBoard = TaskFramesGame.useBoard;

/** "3 times" for a count, so the copy reads like the count pass it came from. */
function ran(bar: FramesBar): string {
  return `${bar.letter} ran ${countLabel(bar.count, 'time')}`;
}

export function TaskFramesGameProvider({
  children,
  gameId = FRAMES_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<FramesLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<FramesState>(levelId, () => createState(level));
  const bars = useMemo(() => countBars(level.tasks), [level]);
  const layout = useMemo(() => frameLayout(level, state), [level, state]);
  const frame = frameSize(state.maxF, state.countMax, level.n);
  const len = level.tasks.length;

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: FramesMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const bar = result.bar;
        const maxF = result.maxF ?? state.maxF;
        if (result.reason === 'done') {
          failAction('The answer is in — ↵ takes the next level.');
        } else if (result.reason === 'scanOver') {
          failAction(
            `Every letter is scanned — maxF = ${maxF} and countMax = ${state.countMax} are final. Compare the frame with len: f or l.`,
          );
        } else if (result.reason === 'scanOpen' && bar) {
          const left = bars.length - state.cursor;
          failAction(
            `Still scanning — ${countLabel(left, 'letter')} left, and a busier one could still stretch the frame. Read ${bar.letter} first: m, t or s.`,
          );
        } else if (result.reason === 'aboveMax' && bar) {
          failAction(
            move.kind === 'tie'
              ? `${ran(bar)}, above maxF = ${maxF} — that is no tie, it is the new busiest letter. m sets maxF = ${bar.count} and resets countMax to 1.`
              : `${ran(bar)}, above maxF = ${maxF} — skipping it would leave the frame too short for its cooldowns. m sets maxF = ${bar.count} and resets countMax to 1.`,
          );
        } else if (result.reason === 'tiesMax' && bar) {
          failAction(
            move.kind === 'max'
              ? `${ran(bar)}, equal to maxF = ${maxF} — a new max needs more than ${maxF}. It ties: t raises countMax so the last row makes room for it.`
              : `${ran(bar)}, equal to maxF = ${maxF} — skipping it would leave it out of the last row. It ties: t raises countMax.`,
          );
        } else if (result.reason === 'belowMax' && bar) {
          failAction(
            move.kind === 'max'
              ? `${ran(bar)}, below maxF = ${maxF} — it cannot be the new max. Skip it with s: it only fills cells the busiest letters leave open.`
              : `${ran(bar)}, below maxF = ${maxF} — it ties nothing at the top. Skip it with s.`,
          );
        } else if (result.reason === 'frameShort') {
          failAction(
            `frame = ${result.frame} is shorter than len = ${result.len} — every task still needs its own interval, so the answer cannot be below ${result.len}. Length wins: l.`,
          );
        } else if (result.reason === 'lengthShort') {
          failAction(
            `len = ${result.len} is shorter than frame = ${result.frame} — the busiest letter needs ${result.frame} intervals to cool down between its runs. Frame wins: f.`,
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
        const idle = next.answer! - len;
        finishLevel(
          spent,
          next.verdict === 'frame'
            ? `Answer ${next.answer} = frame: the cooldown forces ${countLabel(idle, 'idle interval')} — ${countLabel(spent, 'action')} against par ${level.par}.`
            : `Answer ${next.answer} = len: the tasks fill every gap and no interval idles — ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      const bar = result.bar!;
      const scanned = next.cursor >= bars.length;
      const nextFrame = frameSize(next.maxF, next.countMax, level.n);
      const read =
        result.kind === 'max'
          ? `${ran(bar)} — new maxF = ${next.maxF}, countMax = 1: ${countLabel(next.maxF, 'row')} now.`
          : result.kind === 'tie'
            ? `${bar.letter} ties maxF = ${next.maxF} — countMax = ${next.countMax}, so the last row widens to ${countLabel(next.countMax, 'cell')}.`
            : `${ran(bar)}, below maxF = ${next.maxF} — it only fills cells the busiest letters leave open.`;
      setMessage(
        scanned
          ? `${read} Scan done: frame = (${next.maxF} − 1)·(${level.n} + 1) + ${next.countMax} = ${nextFrame} against len = ${len}.`
          : read,
      );
    },
    [
      actions,
      bars.length,
      failAction,
      finishLevel,
      len,
      level,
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

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      switch (key) {
        case 'm':
          step({ kind: 'max' });
          break;
        case 't':
          step({ kind: 'tie' });
          break;
        case 's':
          step({ kind: 'skip' });
          break;
        case 'f':
          step({ kind: 'frame' });
          break;
        case 'l':
          step({ kind: 'length' });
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

  const value = useMemo<TaskFramesGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      bars,
      phase: phaseOf(level, state),
      layout,
      frame,
      len,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, bars, level, layout, frame, len, resetLevel, handleKey],
  );

  return <TaskFramesGame.Provider value={value}>{children}</TaskFramesGame.Provider>;
}
