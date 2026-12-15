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
  ledgerTotal,
  openWheel,
  prefixOf,
  readingCount,
  untriedIndices,
  type OdometerLevel,
  type OdometerMove,
  type OdometerSlot,
  type OdometerState,
} from './engine/odometer';

export const ODOMETER_GAME_ID = 'product-enum';

export type ProductEnumGameContextValue = DojoGameContextValue<
  OdometerLevel,
  {
    state: OdometerState;
    /** The wheel the player is standing on, 0-based. */
    wheel: number;
    /** The reading spelled by the closed wheels so far. */
    prefix: string;
    /** Candidate indices the open wheel has not run under this prefix. */
    untried: readonly number[];
    /** True when the open wheel is spent and the only legal move is the carry. */
    spent: boolean;
    /** How many readings the walk visits in total, duplicates included. */
    total: number;
    /** How many distinct readings the ledger holds once the walk is done. */
    distinct: number;
  }
>;

const ProductEnumGame = createDojoGameContext<ProductEnumGameContextValue>(
  'useProductEnumGame',
  'ProductEnumGameProvider',
);

export const useProductEnumGame = ProductEnumGame.useGame;
export const useProductEnumBoard = ProductEnumGame.useBoard;

/**
 * Name candidates by the key that sets them, not by their name alone: a wheel
 * may list the same name twice (two arrays sharing an item), and a bit wheel's
 * names are "0" and "1", which read as counts beside a number. "key 2 (cat)"
 * is unambiguous on every board and tells the player which key to press.
 */
function listKeys(slot: OdometerSlot, indexes: readonly number[]): string {
  const names = indexes.map((index) => `key ${index + 1} (${slot.menu[index]})`);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

export function ProductEnumGameProvider({
  children,
  gameId = ODOMETER_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<OdometerLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<OdometerState>(levelId, () => createState(level));
  const total = useMemo(() => readingCount(level), [level]);
  const distinct = useMemo(() => ledgerTotal(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: OdometerMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const slot = level.slots[result.wheel];
        const wheelName = slot?.label ?? `wheel ${result.wheel + 1}`;
        if (result.reason === 'done') {
          failAction('Every reading is visited — the walk is over. ↵ takes the next level.');
        } else if (result.reason === 'noSuchCandidate') {
          failAction(
            `${wheelName} has only ${countLabel(slot?.menu.length ?? 0, 'candidate')} — press 1 to ${slot?.menu.length ?? 0} to set one.`,
          );
        } else if (result.reason === 'alreadyTried' && slot) {
          const ran = `key ${(result.candidateIndex ?? 0) + 1} (${result.candidate})`;
          failAction(
            result.untried.length > 0
              ? `${ran} already ran on ${wheelName} under this prefix — the loop runs each key once. Still untried here: ${listKeys(slot, result.untried)}.`
              : `${ran} already ran on ${wheelName} under this prefix, and so did every other key — the wheel is spent, so carry back with c.`,
          );
        } else if (result.reason === 'notExhausted' && slot) {
          failAction(
            `${wheelName} is not spent yet — its loop still owes ${listKeys(slot, result.untried)}. Set ${result.untried.length === 1 ? 'it' : 'one of them'} before you carry.`,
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
          next.dupes > 0
            ? `${countLabel(next.visited, 'reading')} visited, ${countLabel(next.dupes, 'duplicate')} dropped by the key set, ${countLabel(next.emitted.length, 'distinct reading')} on the ledger — ${countLabel(spent, 'action')} against par ${level.par}.`
            : `All ${countLabel(next.emitted.length, 'reading')} on the ledger, each visited exactly once — ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      if (result.kind === 'carry') {
        const slot = level.slots[result.wheel]!;
        const landed = slot.label;
        const owed = listKeys(slot, untriedIndices(level, next));
        setMessage(
          result.rolled && result.rolled > 1
            ? `Carried through ${countLabel(result.rolled, 'spent wheel')} at once — back on ${landed}, which still owes ${owed}.`
            : `Carried back to ${landed} — it still owes ${owed}.`,
        );
      } else if (result.reading !== undefined) {
        const left = total - next.visited;
        setMessage(
          result.duplicate
            ? `${result.reading} again — already on the ledger, so the key set drops it. ${countLabel(left, 'reading')} still to visit.`
            : `Emitted ${result.reading} — ${next.emitted.length} on the ledger, ${countLabel(left, 'reading')} still to visit.`,
        );
      } else {
        const slot = level.slots[result.wheel]!;
        const opened = level.slots[result.wheel + 1]?.label ?? 'the next wheel';
        setMessage(
          `${slot.label} set to ${slot.menu[next.path[result.wheel]!]} — ${opened} opens fresh, with its whole menu untried.`,
        );
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      level,
      setActions,
      setError,
      setMessage,
      setState,
      state,
      total,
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
        // These four digits are the key set MAX_MENU stands for: a level whose
        // wheel lists more candidates than this is refused by the engine.
        case '1':
        case '2':
        case '3':
        case '4':
          step({ kind: 'commit', index: Number(key) - 1 });
          break;
        case 'c':
        case 'Backspace':
          step({ kind: 'carry' });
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

  // Engine-derived only, so a refused key leaves the board view unchanged.
  const untried = useMemo(() => untriedIndices(level, state), [level, state]);

  const value = useMemo<ProductEnumGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      wheel: openWheel(state),
      prefix: prefixOf(level, state),
      untried,
      spent: !state.done && untried.length === 0,
      total,
      distinct,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, untried, total, distinct, resetLevel, handleKey],
  );

  return <ProductEnumGame.Provider value={value}>{children}</ProductEnumGame.Provider>;
}
