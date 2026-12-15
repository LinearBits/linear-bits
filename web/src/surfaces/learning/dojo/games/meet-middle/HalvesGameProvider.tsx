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
  leftHalf,
  rightHalf,
  wantedFor,
  type HalvesLevel,
  type HalvesMove,
  type HalvesState,
} from './engine/halves';

export const HALVES_GAME_ID = 'meet-middle';

/** What the phase the player is standing in is called in the copy. */
const PHASE_NAME = {
  enumerate: 'the left walk',
  sort: 'the sort',
  match: 'the search',
  done: 'the settled level',
} as const;

export type HalvesGameContextValue = DojoGameContextValue<
  HalvesLevel,
  {
    state: HalvesState;
    /** The left team's readings — the half being walked by hand. */
    left: readonly number[];
    /** The right team's readings — the half whose sums arrived pre-computed. */
    right: readonly number[];
    /** The left sum the search is currently spending probes on. */
    query: number | null;
    /** target − query: the number the sorted table is being asked for. */
    wanted: number | null;
  }
>;

const HalvesGame = createDojoGameContext<HalvesGameContextValue>(
  'useHalvesGame',
  'HalvesGameProvider',
);

export const useHalvesGame = HalvesGame.useGame;
export const useHalvesBoard = HalvesGame.useBoard;

export function HalvesGameProvider({
  children,
  gameId = HALVES_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<HalvesLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<HalvesState>(levelId, () => createState(level));
  const left = useMemo(() => leftHalf(level), [level]);
  const right = useMemo(() => rightHalf(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: HalvesMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'notEnumerating') {
          failAction(`The left half is fully walked — you are on ${PHASE_NAME[state.phase]} now.`);
        } else if (result.reason === 'takeTried') {
          failAction(
            'Take is already walked under this prefix — the branch still owed here is skip (s).',
          );
        } else if (result.reason === 'skipTried') {
          failAction(
            'Skip is already walked under this prefix — the branch still owed here is take (t).',
          );
        } else if (result.reason === 'notSorting') {
          failAction(`Nothing to bubble while you are on ${PHASE_NAME[state.phase]}.`);
        } else if (result.reason === 'pairInOrder') {
          failAction(
            `${result.value} then ${result.other} already reads low to high — step the cursor on with n.`,
          );
        } else if (result.reason === 'notMatching') {
          failAction(
            `No search is running yet — finish ${PHASE_NAME[state.phase]} before you probe.`,
          );
        } else if (result.reason === 'alreadyDialled') {
          failAction('The probe already sits on the middle of the window — settle it with ↵ or -.');
        } else if (result.reason === 'noProbe') {
          failAction('Dial the middle with m first — a binary search compares before it cuts.');
        } else if (result.reason === 'probeTooLow') {
          failAction(
            `The probe reads ${result.value}, under the ${result.wanted} this sum needs — everything left of it is smaller still. Keep the upper half with -.`,
          );
        } else if (result.reason === 'probeTooHigh') {
          failAction(
            `The probe reads ${result.value}, over the ${result.wanted} this sum needs — keep the lower half with ↵.`,
          );
        } else if (result.reason === 'exactHit') {
          failAction(`${result.value} is exactly the partner this sum needs — record it with ↵.`);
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
        // Subsets against subsets, never keypresses against subsets: the two
        // halves between them enumerate 2^k + 2^(n-k), where the whole valley
        // holds 2^n. Actions are only ever compared with par.
        const halved = 2 ** left.length + 2 ** right.length;
        const whole = 2 ** level.items.length;
        finishLevel(
          spent,
          level.phases === 1
            ? `Left half walked: ${countLabel(next.leftSums.length, 'subset sum')} logged for ${countLabel(spent, 'action')}.`
            : level.phases === 2
              ? 'Your half is enumerated and the far table is sorted — the join is one search away.'
              : `${countLabel(next.pairs.length, 'pair')} reached ${level.target} for ${countLabel(spent, 'action')} against par ${level.par} — the halves enumerate ${countLabel(halved, 'subset')} between them, not the ${countLabel(whole, 'subset')} of the whole valley.`,
        );
        return;
      }

      if (result.logged !== undefined) {
        setMessage(
          next.phase === 'sort'
            ? `Left half done — ${countLabel(next.leftSums.length, 'subset sum')} logged. Now put the far table in order.`
            : `Logged ${result.logged} — ${countLabel(next.leftSums.length, 'subset sum')} of ${2 ** left.length} walked.`,
        );
      } else if (result.kind === 'take' || result.kind === 'skip') {
        const reading = left[next.path.length - 1];
        setMessage(
          `Reading ${reading} ${result.kind === 'take' ? 'taken' : 'skipped'} — the trail is ${next.path.length} deep.`,
        );
      } else if (result.kind === 'swap') {
        setMessage(
          `Swapped ${next.table[state.cursor + 1]} back past ${next.table[state.cursor]} — one inversion gone.`,
        );
      } else if (result.kind === 'next') {
        setMessage(
          next.phase === 'match'
            ? 'Table sorted — every left sum can now be one binary search instead of a scan.'
            : next.cursor === 0
              ? 'Pass over, still out of order — bubble sort goes round again.'
              : `Cursor on the pair at slot ${next.cursor + 1}.`,
        );
      } else if (result.kind === 'dial') {
        setMessage(
          `Probe on ${next.table[next.probe!]}, against the ${level.target - next.queries[next.searchAt]!} this sum needs.`,
        );
      } else if (result.matched) {
        const pair = next.pairs[next.pairs.length - 1]!;
        setMessage(`${pair.left} + ${pair.right} = ${level.target} — pair recorded.`);
      } else {
        const size = next.hi - next.lo;
        setMessage(
          next.searchAt !== state.searchAt
            ? 'Window empty — that sum has no partner, and proving it cost a handful of probes.'
            : `Kept the ${result.kind === 'lower' ? 'lower' : 'upper'} half — ${countLabel(size, 'slot')} still in play.`,
        );
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      left,
      level,
      right,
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
        case 't':
          step({ kind: 'take' });
          break;
        case 's':
          step({ kind: 'skip' });
          break;
        case 'w':
          step({ kind: 'swap' });
          break;
        case 'n':
          step({ kind: 'next' });
          break;
        case 'm':
          step({ kind: 'dial' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'lower' });
          break;
        case '-':
          step({ kind: 'upper' });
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

  const value = useMemo<HalvesGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      left,
      right,
      query: state.queries[state.searchAt] ?? null,
      wanted: wantedFor(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, left, right, resetLevel, handleKey],
  );

  return <HalvesGame.Provider value={value}>{children}</HalvesGame.Provider>;
}
