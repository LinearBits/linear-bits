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
  banFor,
  createState,
  expectedAnswers,
  isClosed,
  isComplete,
  mustEmit,
  pathValues,
  remainingFor,
  type ChooseBan,
  type ChooseLevel,
  type ChooseMove,
  type ChooseState,
} from './engine/choose';

export const CHOOSE_GAME_ID = 'take-skip';

export function formatAnswer(values: readonly number[]): string {
  return values.length === 0 ? '{ }' : `{ ${values.join(', ')} }`;
}

export type TakeSkipGameContextValue = DojoGameContextValue<
  ChooseLevel,
  {
    state: ChooseState;
    /** Budget mode: target minus the path; null elsewhere. */
    remaining: number | null;
    /** The rule that forbids the item under the pointer, if any. */
    ban: ChooseBan | null;
    /** This node must be recorded before anything else happens. */
    owed: boolean;
    /** This node has no branches left by rule. */
    closed: boolean;
    /** How many answers the recipe records on this board. */
    expectedCount: number;
  }
>;

const TakeSkipGame = createDojoGameContext<TakeSkipGameContextValue>(
  'useTakeSkipGame',
  'TakeSkipGameProvider',
);

export const useTakeSkipGame = TakeSkipGame.useGame;
export const useTakeSkipBoard = TakeSkipGame.useBoard;

export function TakeSkipGameProvider({
  children,
  gameId = CHOOSE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ChooseLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<ChooseState>(levelId, () => createState(level));
  const expectedCount = useMemo(() => expectedAnswers(level).length, [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: ChooseMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const k = level.k ?? 0;
        const remaining = result.remaining ?? 0;
        const length = result.length ?? 0;
        switch (result.reason) {
          case 'done':
            failAction('The walk is finished — ↵ takes the next level.');
            break;
          case 'recordFirst':
            failAction(
              level.mode === 'subsets'
                ? 'Every call records its path before it branches — press e first.'
                : level.mode === 'choose'
                  ? `The path is ${k} long: collect it with e before anything else.`
                  : 'The remainder is 0 — record this combination with e before you back up.',
            );
            break;
          case 'alreadyRecorded':
            failAction(
              'This path is already in the ledger — take the item under the pointer (t) or back up (u).',
            );
            break;
          case 'nothingToRecord':
            failAction(
              level.mode === 'choose'
                ? `The path is ${length} long, not ${k} — only a full path is collected. Keep taking (t).`
                : `${remaining} is still owed — a path is recorded only when its remainder hits 0.`,
            );
            break;
          case 'closed':
            failAction(
              level.mode === 'choose'
                ? `The path is already ${k} long — nothing more fits. Back up with u.`
                : 'The remainder is 0 — this node takes nothing more. Back up with u.',
            );
            break;
          case 'noItemsLeft':
            failAction(
              'The pointer is past the last item — this node is exhausted, back up with u.',
            );
            break;
          case 'overBudget':
            failAction(
              `${result.item} is over the ${remaining} remaining, and no later item is smaller — skip breaks the loop (s).`,
            );
            break;
          case 'duplicate':
            failAction(
              `${result.item} equals the value this node just tried — taking it would record the same combination twice. Skip it (s).`,
            );
            break;
          case 'tooFewLeft':
            failAction(
              `Starting at ${result.item} leaves fewer than the ${k - length} still needed — the path could never reach ${k}. Break with s.`,
            );
            break;
          case 'skipLegalItem':
            failAction(
              `${result.item} is allowed here — the loop tries every item from the start index on. Take it (t).`,
            );
            break;
          case 'itemsUntried': {
            // The pop branch refuses whatever the pointer is standing on, banned
            // or not — so name the key that would actually move it.
            const blocked = banFor(level, state, state.pointer);
            failAction(
              blocked
                ? `${result.item} is still under the pointer — the rule forbids taking it, so clear it with s before backing up.`
                : `${result.item} is still untried under this prefix — take it (t) before backing up.`,
            );
            break;
          }
          case 'atRoot':
            failAction('You are at the root with items still to try — there is nothing to pop.');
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
        finishLevel(
          spent,
          `Ledger full: ${countLabel(next.ledger.length, 'answer')} recorded for ${countLabel(spent, 'action')} against par ${level.par} — every branch tried, nothing recorded twice.`,
        );
        return;
      }

      const path = formatAnswer(pathValues(level, next.path));
      if (result.kind === 'emit') {
        setMessage(
          `Recorded ${formatAnswer(result.recorded ?? [])} — ${next.ledger.length} of ${expectedCount} in the ledger.`,
        );
      } else if (result.kind === 'take') {
        const tail =
          level.mode === 'budget'
            ? `${remainingFor(level, next)} remaining.`
            : level.mode === 'choose'
              ? `${next.path.length} of ${level.k} long.`
              : 'pointer moves on.';
        setMessage(`Took ${result.item} — path is ${path}, ${tail}`);
      } else if (result.kind === 'skip') {
        setMessage(
          result.ban === 'duplicate'
            ? `Skipped the twin ${result.item} — one slot only, the loop goes on.`
            : result.ban === 'overBudget'
              ? `Break — ${result.item} is over budget, so the whole sorted tail is too.`
              : `Break — from ${result.item} on there are too few items left to fill the path.`,
        );
      } else {
        setMessage(`Released ${result.item} — back to ${path}, pointer just past it.`);
      }
    },
    [
      actions,
      expectedCount,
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
      switch (key) {
        case 't':
          step({ kind: 'take' });
          break;
        case 's':
          step({ kind: 'skip' });
          break;
        case 'e':
        case 'Enter':
          step({ kind: 'emit' });
          break;
        case 'u':
        case 'Backspace':
          step({ kind: 'pop' });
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

  const value = useMemo<TakeSkipGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      remaining: remainingFor(level, state),
      ban: banFor(level, state, state.pointer),
      owed: mustEmit(level, state) && !state.emitted,
      closed: isClosed(level, state),
      expectedCount,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, expectedCount, resetLevel, handleKey],
  );

  return <TakeSkipGame.Provider value={value}>{children}</TakeSkipGame.Provider>;
}
