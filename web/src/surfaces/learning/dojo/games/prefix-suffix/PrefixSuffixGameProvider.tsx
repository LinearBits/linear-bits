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
  cellStage,
  createState,
  expectedOut,
  isComplete,
  leftProduct,
  phaseOf,
  times,
  type SidesLevel,
  type SidesMove,
  type SidesPhase,
  type SidesState,
} from './engine/sides';

export const SIDES_GAME_ID = 'prefix-suffix';

export type PrefixSuffixGameContextValue = DojoGameContextValue<
  SidesLevel,
  {
    state: SidesState;
    /** The row both passes end on — the brute-force answer. */
    goal: readonly number[];
    phase: SidesPhase;
    /** Out slots that hold their final product. */
    finals: number;
  }
>;

const PrefixSuffixGame = createDojoGameContext<PrefixSuffixGameContextValue>(
  'usePrefixSuffixGame',
  'PrefixSuffixGameProvider',
);

export const usePrefixSuffixGame = PrefixSuffixGame.useGame;
export const usePrefixSuffixBoard = PrefixSuffixGame.useBoard;

export function PrefixSuffixGameProvider({
  children,
  gameId = SIDES_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SidesLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<SidesState>(levelId, () => createState(level));
  const goal = useMemo(() => expectedOut(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: SidesMove) => {
      const result = applyMove(level, state, move);
      const n = level.nums.length;
      const { i } = state;
      const reg = state.pass === 1 ? 'pre' : 'suf';
      if (!result.ok) {
        if (result.reason === 'done') {
          failAction('Both passes are finished — ↵ takes the next level.');
        } else if (result.reason === 'passOver') {
          failAction(
            `Pass 1 is done — i = ${n} is past the last slot and every out[k] holds its left product. Turn around with ↵.`,
          );
        } else if (result.reason === 'turnEarly') {
          failAction(
            state.pass === 1
              ? `Pass 1 is not done — out[${i}..${n - 1}] still owe their left products. Turning now would leave them blank.`
              : `You already turned around — pass 2 ends on its own once i walks off the left end.`,
          );
        } else if (result.reason === 'foldFirst') {
          const folded = times(result.register!, result.value!);
          failAction(
            state.pass === 1
              ? `Folding nums[${i}] = ${result.value} into pre first would make it ${folded} — out[${i}] would then hold nums[${i}] inside its own product. Write out[${i}] = pre = ${result.register} with w first.`
              : `Folding nums[${i}] = ${result.value} into suf first would make it ${folded} — out[${i}] would then pick up nums[${i}], its own value. Multiply out[${i}] by suf = ${result.register} with w first.`,
          );
        } else if (result.reason === 'written') {
          failAction(
            state.pass === 1
              ? `out[${i}] already holds ${result.slot}, the product left of ${i} — fold nums[${i}] = ${result.value} into pre with m.`
              : `out[${i}] already holds ${result.slot} = left × right — another × suf would count the right side twice. Fold nums[${i}] = ${result.value} into suf with m.`,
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
          `Both sides multiplied in: out = [${next.out.join(', ')}] — two passes, no division, ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      if (result.kind === 'turn') {
        setMessage(
          `Turned around: i = ${next.i}, suf = 1. Pass 2 walks left and multiplies each slot by the product to its right.`,
        );
      } else if (result.kind === 'write') {
        setMessage(
          state.pass === 1
            ? `out[${i}] = pre = ${next.out[i]} — the product of everything left of ${i}${i === 0 ? ' (nothing yet, so 1)' : ''}. nums[${i}] is not in it.`
            : `out[${i}] = ${leftProduct(level.nums, i)} × ${state.suf} = ${next.out[i]} — left of ${i} times right of ${i}: final.`,
        );
      } else {
        const now = state.pass === 1 ? next.pre : next.suf;
        const span = state.pass === 1 ? `nums[0..${i}]` : `nums[${i}..${n - 1}]`;
        setMessage(
          state.pass === 1 && next.i === n
            ? `pre = ${result.before} × ${level.nums[i]} = ${now}, the product of the whole row. Pass 1 is done — every out[k] holds its left product.`
            : `${reg} = ${result.before} × ${level.nums[i]} = ${now} — the product of ${span}, ready for out[${next.i}].`,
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
        case 'w':
          step({ kind: 'write' });
          break;
        case 'm':
          step({ kind: 'fold' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'turn' });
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

  const finals = state.out.filter((_, index) => cellStage(state, index) === 'final').length;

  const value = useMemo<PrefixSuffixGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      goal,
      phase: phaseOf(state),
      finals,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, goal, finals, resetLevel, handleKey],
  );

  return <PrefixSuffixGame.Provider value={value}>{children}</PrefixSuffixGame.Provider>;
}
