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
  cellAt,
  createState,
  isComplete,
  liveCells,
  type StairLevel,
  type StairMove,
  type StairMoveResult,
  type StairState,
} from './engine/stair';

export const STAIR_GAME_ID = 'staircase';

/** The key that performs each move, as the copy names it. */
const MOVE_KEY: Record<StairMove['kind'], string> = {
  left: 'h',
  down: 'j',
  claim: '↵',
  absent: 'x',
};

export type StairGameContextValue = DojoGameContextValue<
  StairLevel,
  {
    state: StairState;
    /** The value under the cursor, or null once it has walked off the grid. */
    cell: number | null;
    /** How many cells no compare has ruled out yet. */
    live: number;
  }
>;

const StairGame = createDojoGameContext<StairGameContextValue>(
  'useStairGame',
  'StaircaseGameProvider',
);

export const useStairGame = StairGame.useGame;
export const useStairBoard = StairGame.useBoard;

function refusal(
  level: StairLevel,
  state: StairState,
  result: Extract<StairMoveResult, { ok: false }>,
): string {
  const want = MOVE_KEY[result.expected];
  const cell = result.cell;
  switch (result.reason) {
    case 'done':
      return 'The search is settled — ↵ takes the next level, r replays this one.';
    case 'offGrid':
      return level.mode === 'ones'
        ? result.best === null
          ? 'The cursor has left the grid and no 1 was ever seen — declare none with x.'
          : `The cursor has left the grid — commit column ${result.best} with ↵.`
        : `The cursor has left the grid ${state.col < 0 ? 'on the left, so every column is retired' : 'at the bottom, so every row is retired'} and no cell can still hold the key — declare it absent with x.`;
    case 'cellAboveKey':
      return `${cell} is bigger than ${level.key}, and everything below it in this column is bigger still — retire the column by stepping left with ${want}.`;
    case 'cellBelowKey':
      return `${cell} is smaller than ${level.key}, and everything left of it in this row is smaller still — retire the row by stepping down with ${want}.`;
    case 'cellIsKey':
      return `${cell} is the key — claim it with ↵ instead of stepping away from it.`;
    case 'cellIsOne':
      return `This cell is a 1, so a 1 lives in column ${state.col} — record it and try further left with ${want}.`;
    case 'cellIsZero':
      return `This cell is a 0, and every cell left of it in this row is a 0 too — drop a row with ${want}.`;
    case 'notOnKey':
      return cell === undefined
        ? 'Nothing is under the cursor any more — a claim needs the key in hand. Declare it absent with x.'
        : `${cell} is not ${level.key} — a claim is only honest on the key itself. Compare and step with ${want}.`;
    case 'stillWalking': {
      const live = liveCells(level, state);
      return `The cursor is still on the grid, so ${countLabel(live, 'cell')} ${live === 1 ? 'is' : 'are'} unproven — keep comparing, the move here is ${want}.`;
    }
    case 'oneSeen':
      return `A 1 was seen in column ${result.best}, so the answer is not none — commit that column with ↵.`;
    case 'noOneSeen':
      return 'No 1 was seen on the whole walk, so there is no column to commit — declare none with x.';
  }
}

export function StaircaseGameProvider({
  children,
  gameId = STAIR_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<StairLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<StairState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: StairMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        failAction(refusal(level, state, result));
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);

      if (isComplete(next)) {
        const outcome = next.outcome!;
        const whole = level.rows * level.cols;
        const compares = next.retired.length;
        finishLevel(
          spent,
          outcome.kind === 'found'
            ? `${level.key} found at row ${outcome.row}, column ${outcome.col} after ${countLabel(compares, 'compare')} — ${countLabel(whole, 'cell')} on the grid, and the staircase read ${compares + 1} of them.`
            : outcome.kind === 'column'
              ? `Column ${outcome.col} is the leftmost with a 1, proved in ${countLabel(compares, 'compare')} on a ${countLabel(whole, 'cell')} grid.`
              : `${level.mode === 'ones' ? 'No 1 anywhere' : `${level.key} is absent`} — ${countLabel(compares, 'compare')} emptied the live region, all ${countLabel(whole, 'cell')} of it.`,
        );
        return;
      }

      const remaining = liveCells(level, next);
      if (result.kind === 'left') {
        setMessage(
          level.mode === 'ones'
            ? `A 1 in column ${state.col} — column ${state.col} recorded and its ${countLabel(result.retired!, 'live cell')} retired. ${remaining === 0 ? 'Off the left edge: commit with ↵.' : `${countLabel(remaining, 'cell')} still live.`}`
            : `${cellAt(level, state)} > ${level.key}: column ${state.col} retired, ${countLabel(result.retired!, 'cell')} gone. ${remaining === 0 ? 'Off the left edge: declare with x.' : `${countLabel(remaining, 'cell')} still live.`}`,
        );
      } else {
        setMessage(
          level.mode === 'ones'
            ? `A 0 here: row ${state.row} has no 1 further left, ${countLabel(result.retired!, 'cell')} retired. ${remaining === 0 ? `Off the bottom: ${next.best === null ? 'declare none with x' : `commit column ${next.best} with ↵`}.` : `${countLabel(remaining, 'cell')} still live.`}`
            : `${cellAt(level, state)} < ${level.key}: row ${state.row} retired, ${countLabel(result.retired!, 'cell')} gone. ${remaining === 0 ? 'Off the bottom: declare with x.' : `${countLabel(remaining, 'cell')} still live.`}`,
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
        case 'h':
        case 'ArrowLeft':
          step({ kind: 'left' });
          break;
        case 'j':
        case 'ArrowDown':
          step({ kind: 'down' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'claim' });
          break;
        case 'x':
          step({ kind: 'absent' });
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

  const value = useMemo<StairGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      cell: cellAt(level, state),
      live: liveCells(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <StairGame.Provider value={value}>{children}</StairGame.Provider>;
}
