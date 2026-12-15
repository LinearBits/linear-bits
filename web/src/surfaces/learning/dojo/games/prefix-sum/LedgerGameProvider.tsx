import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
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
  currentQuery,
  isComplete,
  phaseOf,
  type LedgerLevel,
  type LedgerMove,
  type LedgerPhase,
  type LedgerQuery,
  type LedgerState,
} from './engine/ledger';

export const LEDGER_GAME_ID = 'prefix-sum';

export type LedgerGameContextValue = DojoGameContextValue<
  LedgerLevel,
  {
    state: LedgerState;
    phase: LedgerPhase;
    /** The range being answered, or null while the pass is still running. */
    query: LedgerQuery | null;
  }
>;

const LedgerGame = createDojoGameContext<LedgerGameContextValue>(
  'useLedgerGame',
  'LedgerGameProvider',
);

export const useLedgerGame = LedgerGame.useGame;
export const useLedgerBoard = LedgerGame.useBoard;

export function LedgerGameProvider({
  children,
  gameId = LEDGER_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<LedgerLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<LedgerState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: LedgerMove) => {
      const query = level.queries[state.queryAt] ?? null;
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'done') {
          failAction('The page is settled — ↵ opens the next level, r replays this one.');
        } else if (result.reason === 'ledgerBuilt') {
          failAction(
            `The pass is done — P[${level.values.length}] is on the page. From here every answer is two picks, not more adding.`,
          );
        } else if (result.reason === 'passForward') {
          failAction(
            'An accumulation pass runs forward only — → carries the total into the next cell.',
          );
        } else if (result.reason === 'notBuiltYet') {
          failAction(
            `Nothing to pick yet — the ledger has only reached P[${state.prefix.length - 1}]. Finish the pass with →.`,
          );
        } else if (result.reason === 'edge') {
          failAction(`The ledger ends here — entries run P[0] through P[${level.values.length}].`);
        } else if (result.reason === 'wrongOrder') {
          failAction(
            `That is the left entry — the identity reads P[r] − P[l−1], so pick P[${result.expected}] first.`,
          );
        } else if (result.reason === 'wrongRight') {
          failAction(
            `sum(${query?.l}..${query?.r}) starts from its right edge: pick P[${result.expected}], the total through entry ${query?.r}.`,
          );
        } else if (result.reason === 'offByOne') {
          failAction(
            `One cell too far — the left pick is P[${result.expected}], not P[${query?.l}], or entry ${query?.l} falls out of the sum.`,
          );
        } else if (result.reason === 'wrongLeft') {
          failAction(
            `P[${query?.r}] is in hand — now remove everything before entry ${query?.l}: that is P[${result.expected}].`,
          );
        }
        return;
      }
      setState(result.state);
      setError(false);
      // Walking the ledger is free: only extends and picks spend actions.
      if (!result.costs) return;
      const spent = actions + 1;
      setActions(spent);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        finishLevel(spent, 'Every range settled from one pass — the ledger paid for itself.');
        return;
      }
      if (result.kind === 'extend') {
        const at = result.state.prefix.length - 1;
        setMessage(
          at === level.values.length
            ? 'Ledger built — one pass, and every range question left is two picks.'
            : `P[${at}] = ${result.state.prefix[at]} — the running total through entry ${at}.`,
        );
      } else if (result.settled && query) {
        const right = result.state.prefix[query.r]!;
        const left = result.state.prefix[query.l - 1]!;
        setMessage(
          `sum(${query.l}..${query.r}) = ${right} − ${left} = ${right - left}. Next range, same ledger.`,
        );
      } else if (query) {
        setMessage(
          `P[${query.r}] = ${result.state.prefix[query.r]} in hand — now subtract the total before entry ${query.l}.`,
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
        case 'ArrowRight':
          // One key, two jobs: the pass extends the ledger, the walk moves on it.
          step(phaseOf(level, state) === 'build' ? { kind: 'extend' } : { kind: 'move', dir: 1 });
          break;
        case 'ArrowLeft':
          step({ kind: 'move', dir: -1 });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'pick' });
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
    [
      complete,
      handleCompleteKey,
      level,
      resetLevel,
      setShowIntro,
      showIntro,
      state,
      step,
      stepLevel,
    ],
  );

  const value = useMemo<LedgerGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      phase: phaseOf(level, state),
      query: currentQuery(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <LedgerGame.Provider value={value}>{children}</LedgerGame.Provider>;
}
