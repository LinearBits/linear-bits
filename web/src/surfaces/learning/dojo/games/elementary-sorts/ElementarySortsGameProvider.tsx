import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { countLabel, plural } from '@/lib/utils/plural';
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
  MODE_NAME,
  applyMove,
  createState,
  inversionCount,
  isComplete,
  type RippleLevel,
  type RippleMode,
  type RippleMove,
  type RippleState,
} from './engine/ripple';

export const RIPPLE_GAME_ID = 'elementary-sorts';

/** The keys the other two sorts would reach for, named so a refusal can teach. */
const MODE_KEYS: Record<RippleMode, string> = {
  bubble: 'n walks an ordered pair, s swaps an inverted one, p seals the pass',
  insertion: 't takes the next key, s shifts it left, p places it',
  selection: 'n walks past a tile, m marks a new minimum, p places it',
};

export type RippleGameContextValue = DojoGameContextValue<
  RippleLevel,
  {
    state: RippleState;
    mode: RippleMode;
    /** Inversions the strip started with — the swap budget of the adjacent-swap sorts. */
    inversions: number;
  }
>;

const RippleGame = createDojoGameContext<RippleGameContextValue>(
  'useRippleGame',
  'ElementarySortsGameProvider',
);

export const useRippleGame = RippleGame.useGame;
export const useRippleBoard = RippleGame.useBoard;

export function ElementarySortsGameProvider({
  children,
  gameId = RIPPLE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<RippleLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<RippleState>(levelId, () => createState(level));
  const inversions = useMemo(() => inversionCount(level.values), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: RippleMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const { left, right } = result;
        switch (result.reason) {
          case 'done':
            failAction('The strip is sealed — ↵ takes the next level, r replays this one.');
            break;
          case 'wrongMode':
            failAction(
              `That key belongs to another sort. In ${MODE_NAME[level.mode]} ${MODE_KEYS[level.mode]}.`,
            );
            break;
          case 'inverted':
            failAction(
              `${left} then ${right} is inverted — swap it with s; bubble sort never walks past an inversion.`,
            );
            break;
          case 'inOrder':
            failAction(
              `${left} then ${right} already reads low to high — walk on with n; a swap here would undo nothing.`,
            );
            break;
          case 'passOver':
            failAction(
              state.passSwaps === 0
                ? 'Every pair has its verdict and nothing swapped — seal the whole strip with p.'
                : 'Every pair of this pass has its verdict — seal the pass with p.',
            );
            break;
          case 'passNotOver': {
            const remaining = state.boundary - 1 - state.cursor;
            failAction(
              `The pass is not over — ${countLabel(remaining, 'pair')} ${plural(remaining, 'still needs', 'still need')} a verdict before p can seal.`,
            );
            break;
          }
          case 'noKey':
            failAction('No key in hand — take the next unsorted tile with t first.');
            break;
          case 'keyLifted':
            failAction(
              `Key ${state.values[state.key!]} is already lifted — shift it left with s or place it with p.`,
            );
            break;
          case 'atEdge':
            failAction(
              `Key ${right} is at the left edge — nothing to shift past, place it with p.`,
            );
            break;
          case 'neighbourLarger':
            failAction(
              `${left} is larger than the key ${right} — shift it right with s; the key is not home yet.`,
            );
            break;
          case 'neighbourNotLarger':
            failAction(
              `${left} is not larger than the key ${right} — the key is home, place it with p.`,
            );
            break;
          case 'newMinimum':
            failAction(
              `${right} is below the running minimum ${left} — mark it with m; walking past would lose the minimum.`,
            );
            break;
          case 'notSmaller':
            failAction(
              `${right} is not below the running minimum ${left} — walk on with n; only a strictly smaller tile takes the mark.`,
            );
            break;
          case 'scanOver':
            failAction(`The scan reached the end — place the minimum ${left} with p.`);
            break;
          case 'scanNotOver':
            failAction(
              `The scan is not over — ${countLabel(state.values.length - state.cursor, 'tile')} still to compare before p places the minimum.`,
            );
            break;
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
        const tally =
          level.mode === 'selection'
            ? `${countLabel(next.comparisons, 'comparison')} and ${countLabel(next.swaps, 'swap')} over ${countLabel(next.rounds, 'round')}`
            : `${countLabel(next.comparisons, 'comparison')} and ${countLabel(next.swaps, 'swap')} — one per inversion`;
        // A zero-swap seal always finishes the strip, so the early exit can only
        // be named here — never in the running commentary below.
        const proof = result.earlyExit
          ? ' Zero swaps in that pass — the strip was proven sorted and sealed whole.'
          : '';
        finishLevel(
          spent,
          `Sorted by ${MODE_NAME[level.mode]} in ${countLabel(spent, 'action')} against par ${level.par}: ${tally}.${proof}`,
        );
        return;
      }

      const { left, right } = result;
      if (level.mode === 'bubble') {
        if (result.kind === 'advance') {
          setMessage(
            `${left} ≤ ${right} — in order. ${next.cursor >= next.boundary - 1 ? 'Pass over: seal it with p.' : `Pair ${next.cursor + 1} of ${next.boundary - 1}.`}`,
          );
        } else if (result.kind === 'swap') {
          setMessage(
            `Swapped ${left} past ${right} — one inversion gone, ${countLabel(next.passSwaps, 'swap')} this pass.${next.cursor >= next.boundary - 1 ? ' Pass over: seal it with p.' : ''}`,
          );
        } else {
          setMessage(
            `Pass ${next.rounds} sealed: ${next.values[next.boundary]} is final. ${countLabel(next.boundary, 'tile')} still unsorted.`,
          );
        }
      } else if (level.mode === 'insertion') {
        if (result.kind === 'take') {
          setMessage(
            `Key ${next.values[next.key!]} lifted — compare it with the tile on its left.`,
          );
        } else if (result.kind === 'swap') {
          setMessage(
            `Shifted ${left} right past the key ${right} — one inversion gone${next.key === 0 ? '; the key is at the edge' : ''}.`,
          );
        } else {
          setMessage(
            `${right} placed — the sorted prefix is ${countLabel(next.boundary, 'tile')} long.`,
          );
        }
      } else if (result.kind === 'advance') {
        setMessage(`${right} is not below ${left} — the running minimum holds.`);
      } else if (result.kind === 'mark') {
        setMessage(`${right} is the new running minimum.`);
      } else if (left === right) {
        setMessage(`${left} was already first in the suffix — sealed without a swap.`);
      } else {
        setMessage(
          `Swapped ${left} into slot ${next.boundary} — round ${next.rounds} done with one swap.`,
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

      // The arrows are undocumented aliases — they are in neither the dock nor
      // the pad — so they are claimed only in the modes where they mean
      // something. Claiming them everywhere would let an exploring learner
      // spend an action on a refusal for a key nothing ever offered.
      let handled = true;
      switch (key) {
        case 'n':
          step({ kind: 'advance' });
          break;
        case 'ArrowRight':
          if (level.mode === 'insertion') handled = false;
          else step({ kind: 'advance' });
          break;
        case 's':
          step({ kind: 'swap' });
          break;
        case 'ArrowLeft':
          if (level.mode === 'selection') handled = false;
          else step({ kind: 'swap' });
          break;
        case 'm':
          step({ kind: 'mark' });
          break;
        case 't':
          step({ kind: 'take' });
          break;
        case 'p':
        case 'Enter':
        case ' ':
          step({ kind: 'place' });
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
    [complete, handleCompleteKey, level.mode, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<RippleGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      mode: level.mode,
      inversions,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, inversions, resetLevel, handleKey],
  );

  return <RippleGame.Provider value={value}>{children}</RippleGame.Provider>;
}
