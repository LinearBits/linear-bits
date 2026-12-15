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
  answer,
  applyMove,
  branchesOf,
  cellCount,
  cellValue,
  createState,
  currentCell,
  dependsOn,
  isComplete,
  spanOf,
  type SpanBranches,
  type SpanCell,
  type SpanLevel,
  type SpanMove,
  type SpanRejection,
  type SpanState,
} from './engine/span';

export const SPAN_GAME_ID = 'interval-dp';

/**
 * A refused key is taught, not answered: the law that rejected it is spelled
 * out — in this level's mode — but which of the two shorter spans wins is left
 * on the board for the player to read.
 */
function rejectionMessage(level: SpanLevel, rejection: SpanRejection): string {
  switch (rejection.reason) {
    case 'endsDiffer':
      return `These ends are “${rejection.left}” and “${rejection.right}” — not the same letter, so this span cannot keep both. It has to stand on one of the two spans one character shorter.`;
    case 'endsMatch':
      return level.mode === 'lps'
        ? `These ends are both “${rejection.left}” — a matching pair is never dropped, so keep it and add two to the span inside.`
        : `These ends are both “${rejection.left}” — a matching pair costs no insertion, so the span inside passes straight through.`;
    case 'shorterSpanLoses': {
      const picked = `dp[${rejection.picked.l}][${rejection.picked.r}]`;
      const winner = `dp[${rejection.winner.l}][${rejection.winner.r}]`;
      return level.mode === 'lps'
        ? `${picked} holds ${rejection.pickedValue} and ${winner} holds ${rejection.winnerValue} — ends that differ keep the longer of the two spans one character shorter.`
        : `${picked} costs ${rejection.pickedValue} and ${winner} costs ${rejection.winnerValue} — the insertion goes on top of the cheaper of the two, never the dearer one.`;
    }
    default:
      return 'Every arch in this hall already stands — press r to raise them again.';
  }
}

export type SpanGameContextValue = DojoGameContextValue<
  SpanLevel,
  {
    state: SpanState;
    /** The cell the walk is standing on, or null once the hall is finished. */
    cell: SpanCell | null;
    /** The shorter spans that cell stands on, marked on the board. */
    sources: SpanCell[];
    /** Those same spans, told apart: which key takes which. */
    branches: SpanBranches | null;
    span: number | null;
    /** How many arches this hall asks for in total. */
    cells: number;
  }
>;

const SpanGame = createDojoGameContext<SpanGameContextValue>('useSpanGame', 'SpanGameProvider');

export const useSpanGame = SpanGame.useGame;
export const useSpanBoard = SpanGame.useBoard;

export function SpanGameProvider({
  children,
  gameId = SPAN_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SpanLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<SpanState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: SpanMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        failAction(rejectionMessage(level, result));
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        const solved = answer(level, result.state) ?? 0;
        finishLevel(
          spent,
          level.mode === 'lps'
            ? `The widest arch is up: the longest palindromic subsequence of “${level.text}” is ${countLabel(solved, 'character')} long.`
            : `The widest arch is up: “${level.text}” needs ${countLabel(solved, 'insertion')} to become a palindrome.`,
        );
        return;
      }
      const at = `dp[${result.cell.l}][${result.cell.r}]`;
      const took = result.took;
      if (!took) {
        const ends = level.text[result.cell.l]!;
        setMessage(
          level.mode === 'lps'
            ? `Both ends are “${ends}” — keep the pair and add two to the span inside: ${at} = ${result.value}.`
            : `Both ends are “${ends}” — nothing to insert, so the span inside passes straight through: ${at} = ${result.value}.`,
        );
        return;
      }
      const from = `dp[${took.l}][${took.r}]`;
      const held = cellValue(state, took.l, took.r) ?? 0;
      if (result.tied) {
        setMessage(
          level.mode === 'lps'
            ? `Ends disagree, and both spans one character shorter hold ${held} — either one carries: ${at} = ${result.value}.`
            : `Ends disagree, and both spans one character shorter cost ${held} — one insertion on top of either: ${at} = ${result.value}.`,
        );
        return;
      }
      setMessage(
        level.mode === 'lps'
          ? `Ends disagree — ${from} is the longer of the two spans one character shorter, so ${at} = ${result.value}.`
          : `Ends disagree — ${from} is the cheaper of the two shorter spans, and one insertion goes on top: ${at} = ${result.value}.`,
      );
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
        // The letters of the text are data the player only ever reads, so the
        // three reads get keys of their own — and "=" keeps a plain-letter
        // alias, because layouts that shift it deliver "Dead" instead.
        case '=':
        case 'e':
        case 'E':
          step({ kind: 'match' });
          break;
        // h and j point at the board: the span one column to the LEFT is
        // dp[l][r-1], the right end dropped; the span one row BELOW is
        // dp[l+1][r], the left end dropped.
        case 'h':
        case 'H':
          step({ kind: 'dropRightEnd' });
          break;
        case 'j':
        case 'J':
          step({ kind: 'dropLeftEnd' });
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

  // `currentCell` mints a fresh object every call, so it is derived inside the
  // memo — reading it outside would change the identity on every render.
  // Engine-derived only, so a refused key leaves the board view unchanged.
  const view = useMemo(() => {
    const cell = currentCell(level, state);
    return {
      cell,
      sources: dependsOn(level, state),
      branches: cell ? branchesOf(cell) : null,
      span: cell ? spanOf(cell) : null,
      cells: cellCount(level),
    };
  }, [level, state]);

  const value = useMemo<SpanGameContextValue>(
    () => ({ ...shell, ...levelSet, gameId, state, ...view, resetLevel, handleKey }),
    [shell, levelSet, gameId, state, view, resetLevel, handleKey],
  );

  return <SpanGame.Provider value={value}>{children}</SpanGame.Provider>;
}
