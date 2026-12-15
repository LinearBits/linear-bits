import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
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
  goalRow,
  isComplete,
  phaseOf,
  segmentsFor,
  type FlipLevel,
  type FlipMove,
  type FlipPhase,
  type FlipSegment,
  type FlipState,
} from './engine/flip';

export const FLIP_GAME_ID = 'reversal';

/**
 * What a tile is called in the copy. The level says so — sniffing the tiles
 * cannot tell a row of file bytes from a row of letters standing in for array
 * elements, and would call the wrong one a byte.
 */
function tileNoun(level: FlipLevel): string {
  return level.noun ?? (level.mode === 'words' ? 'character' : 'tile');
}

export type ReversalGameContextValue = DojoGameContextValue<
  FlipLevel,
  {
    state: FlipState;
    /** The ladder of segments the level reverses, in order. */
    segments: readonly FlipSegment[];
    /** The segment the markers stand on. */
    segment: FlipSegment;
    /** The row the ladder ends on. */
    goal: readonly string[];
    phase: FlipPhase;
    /** Swaps made so far on this level. */
    swaps: number;
  }
>;

const ReversalGame = createDojoGameContext<ReversalGameContextValue>(
  'useReversalGame',
  'ReversalGameProvider',
);

export const useReversalGame = ReversalGame.useGame;
export const useReversalBoard = ReversalGame.useBoard;

export function ReversalGameProvider({
  children,
  gameId = FLIP_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<FlipLevel> & { children: ReactNode }) {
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

  const [heldState, setState] = useState<FlipState>(() => createState(level));
  const [heldSwaps, setSwaps] = useState(0);
  // The markers are only ever read against the level they were seated on. A
  // level switch mid-run (the nav, '[' / ']') renders the NEW level's segments
  // before the reset effect below runs, so re-seat them in the same render:
  // otherwise a segment index from the old ladder indexes a shorter new one.
  const [stateFor, setStateFor] = useState(levelId);
  const stale = stateFor !== levelId;
  if (stale) {
    setStateFor(levelId);
    setState(createState(level));
    setSwaps(0);
  }
  const state = stale ? createState(level) : heldState;
  const swaps = stale ? 0 : heldSwaps;
  const segments = useMemo(() => segmentsFor(level), [level]);
  const goal = useMemo(() => goalRow(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
    setSwaps(0);
  }, [level, resetShell]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: FlipMove) => {
      const result = applyMove(level, state, move);
      const noun = tileNoun(level);
      if (!result.ok) {
        if (result.reason === 'done') {
          failAction('The row is settled — ↵ takes the next level.');
        } else if (result.reason === 'markersMet') {
          failAction(
            state.i === state.j
              ? `i and j have met on ${result.left} — the middle ${noun} is its own mirror and stays put. Seal the segment with ↵.`
              : 'i and j have crossed — every pair in this segment is swapped. Seal it with ↵.',
          );
        } else if (result.reason === 'alreadySwapped') {
          failAction(
            `${result.left} and ${result.right} already changed places — swapping again would undo it. Close in with . so i++ and j--.`,
          );
        } else if (result.reason === 'skippedPair') {
          failAction(
            `Closing in now would leave ${result.left} and ${result.right} in their old order forever — the loop never comes back. Swap them with s first.`,
          );
        } else if (result.reason === 'segmentOpen') {
          failAction(
            state.swapped
              ? `i and j are still apart — close in with . before you seal.`
              : `i and j are still apart, and ${result.left} and ${result.right} are unswapped — swap with s, close with ., seal only when they meet.`,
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
      if (result.kind === 'swap') setSwaps((count) => count + 1);

      if (isComplete(next)) {
        const total = swaps + (result.kind === 'swap' ? 1 : 0);
        finishLevel(
          spent,
          level.mode === 'reverse'
            ? `Row reversed in place: ${countLabel(total, 'swap')} settled ${total * 2} of ${countLabel(level.tiles.length, noun)} for ${countLabel(spent, 'action')} against par ${level.par}.`
            : level.mode === 'rotate'
              ? `Rotated with three reversals and no second array — ${countLabel(spent, 'action')} against par ${level.par}.`
              : `Words reversed: one mirror over the string, one over each word — ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      if (result.kind === 'swap') {
        setMessage(
          `${next.row[next.j]} and ${next.row[next.i]} changed places in the same row — no extra array. Close in with . to step both markers.`,
        );
      } else if (result.kind === 'close') {
        const apart = next.j - next.i;
        setMessage(
          apart > 0
            ? `i = ${next.i}, j = ${next.j} — ${countLabel(apart + 1, 'tile')} left in this segment, i and j included.`
            : apart === 0
              ? `i and j meet on ${next.row[next.i]} — it is its own mirror. Seal with ↵.`
              : 'i and j have crossed — the segment is fully mirrored. Seal with ↵.',
        );
      } else {
        const sealed = segments[result.sealed!]!;
        const now = segments[next.seg]!;
        setMessage(
          `${sealed.label} sealed — next: ${now.label}${now.lo >= now.hi ? ' (one tile: nothing to swap)' : ''}.`,
        );
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      level,
      segments,
      setActions,
      setError,
      setMessage,
      state,
      swaps,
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
        case 's':
          step({ kind: 'swap' });
          break;
        case '.':
        case 'c':
          step({ kind: 'close' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'seal' });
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

  const value = useMemo<ReversalGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      segments,
      segment: segments[state.seg] ?? segments[0]!,
      goal,
      phase: phaseOf(state),
      swaps,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, segments, goal, swaps, resetLevel, handleKey],
  );

  return <ReversalGame.Provider value={value}>{children}</ReversalGame.Provider>;
}
