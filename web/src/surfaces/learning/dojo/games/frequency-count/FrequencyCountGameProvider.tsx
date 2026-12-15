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
  currentRail,
  isComplete,
  rackKeys,
  spendFraming,
  type TallyLevel,
  type TallyMove,
  type TallyState,
} from './engine/tally';

export const TALLY_GAME_ID = 'frequency-count';

/** What the phase the player is standing in is called in the copy. */
const PHASE_NAME = {
  tally: 'the count pass',
  cancel: 'the cancel pass',
  spend: 'the spend pass',
  sweep: 'the bucket sweep',
  pick: 'the mode pick',
  scan: 'the scan',
  done: 'the settled level',
} as const;

/** What the second pass is called, mode by mode, for the status row and cards. */
export const MODE_NAME = {
  cancel: 'cancel',
  spend: 'spend',
  buckets: 'bucket sweep',
  unique: 'first unique',
  mode: 'mode',
  custom: 'custom order',
} as const;

/** The keycap printed on a rack cell (1-based). */
export const cellKey = (cell: number): string => String(cell + 1);

export type TallyGameContextValue = DojoGameContextValue<
  TallyLevel,
  {
    state: TallyState;
    /** The rack's keys, one per cell, in keycap order. */
    keys: readonly string[];
    /** The rail the cursor is on right now. */
    rail: readonly string[];
    /** The rail item under the cursor, or null when the rail is spent. */
    item: string | null;
  }
>;

const TallyGame = createDojoGameContext<TallyGameContextValue>(
  'useTallyGame',
  'FrequencyCountGameProvider',
);

export const useTallyGame = TallyGame.useGame;
export const useTallyBoard = TallyGame.useBoard;

export function FrequencyCountGameProvider({
  children,
  gameId = TALLY_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<TallyLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<TallyState>(levelId, () => createState(level));
  const keys = useMemo(() => rackKeys(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: TallyMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const cellName = (cell: number | undefined) =>
          cell === undefined || cell < 0 ? 'its cell' : `cell ${cellKey(cell)} (${keys[cell]})`;
        switch (result.reason) {
          case 'done':
            break;
          case 'noCell':
            failAction(
              `The rack has ${countLabel(keys.length, 'cell')} — keycaps 1 to ${keys.length}.`,
            );
            break;
          case 'wrongCell':
            failAction(
              `The rail reads ${result.item}, and ${result.item} lives in ${cellName(result.expected)} — press ${cellKey(result.expected!)}.`,
            );
            break;
          case 'lengthMismatch':
            failAction(
              `s has ${countLabel(level.source.length, 'letter')} and t has ${countLabel(level.demands[0]?.length ?? 0, 'letter')} — different lengths are never anagrams, so declare no with x before counting anything.`,
            );
            break;
          case 'lengthsMatch':
            failAction(
              'Both strings are the same length, so the length check passes — count s up with its cells first.',
            );
            break;
          case 'notTouching':
            failAction(
              // x is itself refused during a bucket sweep, so naming it here
              // would cost the player a second action for doing as told.
              `The rack is read, not touched, during ${PHASE_NAME[state.phase]} — ${
                state.phase === 'sweep' ? 'collect with e, or stop with q' : 'answer with e or x'
              }.`,
            );
            break;
          case 'railDone':
            failAction(
              state.phase === 'cancel'
                ? 't is fully cancelled — read the rack and settle: ↵ if every cell is 0, x otherwise.'
                : state.phase === 'spend'
                  ? 'Every letter of this demand was paid for — settle it with ↵.'
                  : 'The rail is spent — there is nothing left to answer.',
            );
            break;
          case 'cellEmpty':
            failAction(
              `${result.item} asks for one more, but ${cellName(result.expected)} reads 0 — the source ran out, declare short with x.`,
            );
            break;
          case 'cellHasStock':
            failAction(
              `${cellName(result.expected)} still holds ${result.value} — ${result.item} can be paid for, spend it with ${cellKey(result.expected!)}.`,
            );
            break;
          case 'railLeft':
            failAction(
              state.phase === 'cancel'
                ? `${result.item} of t is still uncancelled — the verdict waits until every t letter has taken one from its cell.`
                : `${result.item} still needs paying for — the demand is only met once its rail is empty.`,
            );
            break;
          case 'notZero':
            failAction(
              `${cellName(result.expected)} reads ${result.value}, not 0 — the tallies do not cancel, declare no with x.`,
            );
            break;
          case 'allZero':
            failAction('Every cell reads 0 — s and t cancel exactly, declare anagram with ↵.');
            break;
          case 'kReached':
            failAction(
              `${countLabel(level.k, 'key')} already collected — top-${level.k} stops here, press q.`,
            );
            break;
          case 'kNotReached':
            failAction(
              `Only ${countLabel(result.value ?? 0, 'key')} out of ${level.k} — keep sweeping down the buckets with e.`,
            );
            break;
          case 'notMax':
            failAction(
              `That cell reads ${result.value}, but ${cellName(result.expected)} reads more — the mode is the biggest count, press ${cellKey(result.expected!)}.`,
            );
            break;
          case 'notFirstMax':
            failAction(
              `${cellName(result.expected)} reads ${result.value} too — two costs tie for the mode, and the rack breaks the tie by the order it met them, so press ${cellKey(result.expected!)}.`,
            );
            break;
          case 'notPicked':
            failAction(
              `This book costs ${result.item}, not the mode cost ${keys[state.picked ?? 0]} — skip it with x.`,
            );
            break;
          case 'isPicked':
            failAction(`This book costs ${result.item}, the mode cost — collect it with e.`);
            break;
          case 'notUnique':
            failAction(
              `${result.item} was counted ${countLabel(result.value ?? 0, 'time')} — not unique, skip it with x.`,
            );
            break;
          case 'isUnique':
            failAction(
              `${result.item} reads 1 in the rack — that is the first unique, take it with e.`,
            );
            break;
          case 'noStock':
            failAction(
              `${result.item} reads 0 — s never held it, so nothing comes out; skip it with x.`,
            );
            break;
          case 'hasStock':
            failAction(
              `${result.item} still reads ${result.value} — emit all ${countLabel(result.value ?? 0, 'copy', 'copies')} with e.`,
            );
            break;
          case 'noStop':
            failAction(
              state.phase === 'sweep'
                ? 'The sweep stops only once k keys are out.'
                : `q stops a bucket sweep — ${PHASE_NAME[state.phase]} has no stop.`,
            );
            break;
          case 'noVerdict':
            failAction(
              state.phase === 'tally'
                ? `Nothing to answer yet — the count pass touches one cell per item, keycaps 1 to ${keys.length}.`
                : state.phase === 'pick'
                  ? 'Pick the mode by touching the cell with the biggest count.'
                  : 'A bucket sweep only emits (e) or stops (q) — every key on its rail belongs in the answer until k is reached.',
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
        let summary: string;
        if (level.mode === 'cancel' || level.mode === 'spend') {
          const yes = next.verdicts.filter(Boolean).length;
          summary =
            level.mode === 'cancel'
              ? `${next.verdicts[0] ? 'Anagram' : 'Not an anagram'} — settled in ${countLabel(spent, 'action')} against par ${level.par}.`
              : spendFraming(level) === 'note'
                ? `${next.verdicts[0] ? 'The note can be built' : 'The note falls short'} — ${countLabel(spent, 'action')} against par ${level.par}.`
                : level.demands.length === 1
                  ? `${next.verdicts[0] ? 'The word fits inside the text' : 'The word does not fit inside the text'} — ${countLabel(spent, 'action')} against par ${level.par}.`
                  : `${yes} of ${countLabel(level.demands.length, 'word')} fit inside the text — ${countLabel(spent, 'action')} against par ${level.par}.`;
        } else if (level.mode === 'unique') {
          summary =
            next.answer === -1
              ? `No letter reads 1 — the answer is -1, settled in ${countLabel(spent, 'action')}.`
              : `${level.source[next.answer!]} at index ${next.answer} is the first unique — ${countLabel(spent, 'action')} against par ${level.par}.`;
        } else {
          summary = `Out: ${next.emitted.join(' ')} — ${countLabel(spent, 'action')} against par ${level.par}.`;
        }
        finishLevel(spent, summary);
        return;
      }

      const railNow = currentRail(level, next);
      if (result.kind === 'touch') {
        if (next.phase !== state.phase) {
          setMessage(
            next.phase === 'cancel'
              ? `s counted. Now every letter of t takes one from its cell.`
              : next.phase === 'spend'
                ? `Source counted — ${countLabel(railNow.length, 'letter')} to pay for.`
                : next.phase === 'sweep'
                  ? `Counted. The buckets read high to low — collect ${level.k} from the top with e.`
                  : next.phase === 'pick'
                    ? 'Costs counted — touch the cell with the biggest count to pick the mode.'
                    : next.phase === 'scan' && state.phase === 'pick'
                      ? `Mode cost ${keys[next.picked!]} picked — walk the shelf: e collects, x skips.`
                      : level.mode === 'unique'
                        ? 'Counted — walk the original: x while the cell reads more than 1, e on the first 1.'
                        : 'Counted — walk the order string: e empties a cell into the output, x skips a 0.',
          );
        } else if (state.phase === 'tally') {
          const cell = move.kind === 'touch' ? move.cell : 0;
          setMessage(
            `${result.item} counted — cell ${cellKey(cell)} reads ${next.counts[cell]}, ${next.at} of ${level.source.length} tallied.`,
          );
        } else if (state.phase === 'cancel') {
          const cell = move.kind === 'touch' ? move.cell : 0;
          setMessage(
            `${result.item} cancelled — cell ${cellKey(cell)} reads ${next.counts[cell]}${next.at >= railNow.length ? '. t is done: settle with ↵ or x.' : '.'}`,
          );
        } else {
          const cell = move.kind === 'touch' ? move.cell : 0;
          setMessage(
            `${result.item} paid for — ${next.counts[cell]} left in cell ${cellKey(cell)}${next.at >= railNow.length ? '. Demand met: settle with ↵.' : '.'}`,
          );
        }
      } else if (result.kind === 'stop') {
        setMessage('Sweep stopped at k.');
      } else if (result.verdict !== undefined) {
        setMessage(
          result.verdict
            ? `Demand met — ${countLabel(next.verdicts.length, 'verdict')} in, rack restocked for the next word.`
            : `Short — declared false, rack restocked for the next word.`,
        );
      } else if (state.phase === 'sweep') {
        setMessage(
          `${result.item} collected — ${next.emitted.length} of ${level.k}${next.emitted.length >= level.k ? ': stop with q.' : '.'}`,
        );
      } else if (level.mode === 'mode') {
        setMessage(
          result.kind === 'yes'
            ? `Book #${state.at + 1} costs ${result.item} — collected.`
            : `Book #${state.at + 1} costs ${result.item} — not the mode, skipped.`,
        );
      } else if (level.mode === 'unique') {
        setMessage(`${result.item} is repeated — skipped.`);
      } else {
        setMessage(
          result.kind === 'yes'
            ? `${result.item} emitted ${countLabel(state.counts[keys.indexOf(result.item!)] ?? 0, 'time')} — cell emptied.`
            : `${result.item} is not in s — nothing to emit.`,
        );
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      keys,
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
      if (/^[1-9]$/.test(key)) {
        step({ kind: 'touch', cell: Number(key) - 1 });
      } else {
        switch (key) {
          case 'e':
          case 'Enter':
          case ' ':
            step({ kind: 'yes' });
            break;
          case 'x':
            step({ kind: 'no' });
            break;
          case 'q':
            step({ kind: 'stop' });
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
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const rail = useMemo(() => currentRail(level, state), [level, state]);

  const value = useMemo<TallyGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      keys,
      rail,
      item: rail[state.at] ?? null,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, keys, rail, resetLevel, handleKey],
  );

  return <TallyGame.Provider value={value}>{children}</TallyGame.Provider>;
}
