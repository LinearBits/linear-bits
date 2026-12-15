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
  bestCut,
  canGrow,
  candidateAt,
  createState,
  exploredCuts,
  finalCell,
  isComplete,
  nextCut,
  segmentOf,
  segmentText,
  traceCuts,
  type SeamCandidate,
  type SeamLevel,
  type SeamMove,
  type SeamSegment,
  type SeamState,
} from './engine/seam';

export const SEAM_GAME_ID = 'cut-dp';

/** What the limit is called in each mode. */
export const LIMIT_NAME = {
  or: 'longest word',
  'min-max': 'shelf width',
  'min-slack': 'line width',
} as const;

/** What a segment is called in each mode. */
export const SEGMENT_NAME = {
  or: 'word',
  'min-max': 'shelf',
  'min-slack': 'line',
} as const;

export function formatValue(level: SeamLevel, value: number | null): string {
  if (value === null) return '·';
  if (level.mode === 'or') return value === 1 ? '✓' : '✗';
  return String(value);
}

export type CutDpGameContextValue = DojoGameContextValue<
  SeamLevel,
  {
    state: SeamState;
    /** The cuts the bracket has reached for the cursor's cell, nearest first. */
    explored: readonly SeamCandidate[];
    /** The cut one grow away, priced for display, or null at the edge. */
    pending: SeamCandidate | null;
    /** The answer's segments once the table is sealed. */
    trace: readonly SeamSegment[] | null;
  }
>;

const CutDpGame = createDojoGameContext<CutDpGameContextValue>('useCutDpGame', 'CutDpGameProvider');

export const useCutDpGame = CutDpGame.useGame;
export const useCutDpBoard = CutDpGame.useBoard;

export function CutDpGameProvider({
  children,
  gameId = SEAM_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SeamLevel> & { children: ReactNode }) {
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

  // The table is stored with the level it belongs to. Selecting the next level
  // re-renders before the reset effect below runs, so without the id the cards
  // and the board would read the previous level's dp row against this level's
  // cells — a shorter row reads back `undefined`.
  const [tracked, setTracked] = useState<{ id: string; state: SeamState }>(() => ({
    id: levelId,
    state: createState(level),
  }));
  const state = useMemo(
    () => (tracked.id === levelId ? tracked.state : createState(level)),
    [tracked, levelId, level],
  );
  const setState = useCallback(
    (next: SeamState) => setTracked({ id: levelId, state: next }),
    [levelId],
  );

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const explored = useMemo(() => exploredCuts(level, state), [level, state]);
  const pending = useMemo(() => {
    const cut = nextCut(level, state);
    return cut === null || state.done ? null : candidateAt(level, state, cut);
  }, [level, state]);
  const trace = useMemo(() => traceCuts(level, state), [level, state]);

  const describe = useCallback(
    (cut: number): string => {
      const [lo, hi] = segmentOf(level, state.cursor, cut);
      const text = segmentText(level, lo, hi);
      if (level.mode === 'or') return `“${text}”`;
      if (level.mode === 'min-slack') return `“${text}”`;
      return hi - lo === 1 ? `book ${lo + 1}` : `books ${lo + 1}–${hi}`;
    },
    [level, state.cursor],
  );

  const step = useCallback(
    (move: SeamMove) => {
      const result = applyMove(level, state, move);
      const cell = state.cursor;
      const grow = level.direction === 'prefix' ? 'g or ←' : 'g or →';
      if (!result.ok) {
        const bestNow = bestCut(level, state);
        if (result.reason === 'edge') {
          failAction(
            level.mode === 'or' && bestNow === null
              ? `Cut ${result.cut} is the edge of the strip — no longer ${SEGMENT_NAME[level.mode]} can start there. Seal dp[${cell}] dead with x.`
              : `Cut ${result.cut} is the edge of the strip — every cut for dp[${cell}] is priced. Seal with the winning cut's digit${bestNow ? ` (${bestNow.cut})` : ''}.`,
          );
        } else if (result.reason === 'overflow') {
          const what = describe(result.cut!);
          const over =
            level.mode === 'or'
              ? `${what} is ${result.measure} letters, past the longest word (${level.limit}) — no cut beyond this can be a word.`
              : level.mode === 'min-max'
                ? `${what} would be ${result.measure} wide on a shelf of ${level.limit} — that cut is illegal, so the bracket stops.`
                : `${what} would be ${result.measure} wide with its spaces on a line of ${level.limit} — that cut is illegal, so the bracket stops.`;
          failAction(
            `${over} ${
              level.mode === 'or' && bestNow === null
                ? `No witness is priced: seal dp[${cell}] dead with x.`
                : `Seal dp[${cell}] with the winning cut's digit${bestNow ? ` (${bestNow.cut})` : ''}.`
            }`,
          );
        } else if (result.reason === 'notACut') {
          failAction(
            level.direction === 'prefix'
              ? `${result.cut} is not a cut for dp[${cell}] — its cuts are 0 to ${cell - 1}, the segment ends at the cell. The bracket stands on cut ${state.frontier}.`
              : `${result.cut} is not a cut for dp[${cell}] — its cuts are ${cell + 1} to ${level.items.length}, the segment starts at the cell. The bracket stands on cut ${state.frontier}.`,
          );
        } else if (result.reason === 'unpriced') {
          failAction(
            `Cut ${result.cut} is not priced yet — the bracket has only reached cut ${state.frontier}. Grow it with ${grow} until it gets there.`,
          );
        } else if (result.reason === 'unexplored') {
          const next = candidateAt(level, state, result.cut!);
          failAction(
            `Cut ${result.cut} still fits — ${describe(result.cut!)} is ${next.measure} of ${level.limit} — and it is unpriced. The recurrence tries every legal cut before it seals: grow with ${grow}.`,
          );
        } else if (result.reason === 'notBest') {
          failAction(
            `Cut ${result.cut} prices ${result.value}, but cut ${result.best} prices ${result.bestValue} — dp[${cell}] keeps the minimum. Seal with ${result.best}.`,
          );
        } else if (result.reason === 'notWitness') {
          const [lo, hi] = segmentOf(level, cell, result.best!);
          failAction(
            `Cut ${result.cut} prices ✗, but cut ${result.best} is a witness: dp[${result.best}] is ✓ and “${segmentText(level, lo, hi)}” is in the dictionary. Seal with ${result.best}.`,
          );
        } else if (result.reason === 'noWitness') {
          const cand = candidateAt(level, state, result.cut!);
          const why =
            cand.cost === 0
              ? `${describe(result.cut!)} is not in the dictionary`
              : `${describe(result.cut!)} is a word but dp[${result.cut}] is ✗`;
          failAction(
            `Cut ${result.cut} is no witness — ${why}. ${
              canGrow(level, state)
                ? `Grow with ${grow} to try a longer word.`
                : `No fitting cut is left: seal dp[${cell}] dead with x.`
            }`,
          );
        } else if (result.reason === 'witnessExists') {
          failAction(
            `dp[${cell}] is reachable — cut ${result.best} is a witness. Seal it with ${result.best}, not x.`,
          );
        } else if (result.reason === 'notOrMode') {
          failAction(
            `x seals a cell ✗ in word break only — here every cell has a cheapest cut. Seal dp[${cell}] with that cut's digit.`,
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
        const final = finalCell(level);
        const answer = formatValue(level, next.dp[final]!);
        const tiles = traceCuts(level, next);
        finishLevel(
          spent,
          level.mode === 'or'
            ? answer === '✓'
              ? `dp[${final}] = ✓ — the string breaks into ${countLabel(tiles?.length ?? 0, 'word')} for ${countLabel(spent, 'action')} against par ${level.par}.`
              : `dp[${final}] = ✗ — no chain of dictionary words tiles the string; proving it took ${countLabel(spent, 'action')} against par ${level.par}.`
            : `dp[${final}] = ${answer} over ${countLabel(tiles?.length ?? 0, SEGMENT_NAME[level.mode])} for ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      if (result.kind === 'grow') {
        const reached = result.reached!;
        setMessage(
          `Cut ${reached.cut}: ${describe(reached.cut)} — ${reached.measure} of ${level.limit} — prices ${formatValue(level, reached.value)}.`,
        );
      } else if (result.kind === 'dead') {
        setMessage(`dp[${result.cell}] = ✗ — no fitting cut reaches it. On to dp[${next.cursor}].`);
      } else {
        setMessage(
          `dp[${result.cell}] = ${formatValue(level, result.sealed!)} via cut ${move.kind === 'seal' ? move.cut : ''}. On to dp[${next.cursor}]: nearest cut priced, grow to see the rest.`,
        );
      }
    },
    [
      actions,
      describe,
      failAction,
      finishLevel,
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
      if (/^[0-9]$/.test(key)) {
        step({ kind: 'seal', cut: Number(key) });
      } else {
        switch (key) {
          case 'g':
            step({ kind: 'grow' });
            break;
          case 'ArrowLeft':
            if (level.direction === 'prefix') step({ kind: 'grow' });
            else
              failAction(
                'This table fills from the right: the bracket grows rightward, with g or →.',
              );
            break;
          case 'ArrowRight':
            if (level.direction === 'suffix') step({ kind: 'grow' });
            else
              failAction(
                'This table fills from the left: the bracket grows leftward, with g or ←.',
              );
            break;
          case 'x':
            step({ kind: 'dead' });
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
    [
      complete,
      failAction,
      handleCompleteKey,
      level.direction,
      resetLevel,
      setShowIntro,
      showIntro,
      step,
      stepLevel,
    ],
  );

  const value = useMemo<CutDpGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      explored,
      pending,
      trace,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, explored, pending, trace, resetLevel, handleKey],
  );

  return <CutDpGame.Provider value={value}>{children}</CutDpGame.Provider>;
}
