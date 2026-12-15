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
  currentOp,
  isComplete,
  popcount,
  type MaskLevel,
  type MaskMove,
  type MaskOp,
  type MaskState,
} from './engine/mask';

export const MASK_GAME_ID = 'bitmask';

export type MaskGameContextValue = DojoGameContextValue<
  MaskLevel,
  {
    state: MaskState;
    op: MaskOp | null;
  }
>;

const MaskGame = createDojoGameContext<MaskGameContextValue>('useMaskGame', 'MaskGameProvider');

export const useMaskGame = MaskGame.useGame;
export const useMaskBoard = MaskGame.useBoard;

export function MaskGameProvider({
  children,
  gameId = MASK_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<MaskLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<MaskState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: MaskMove) => {
      const op = currentOp(level, state);
      const item = op && op.kind === 'test' ? (level.items[op.bit] ?? `item ${op.bit}`) : '';
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'noDial') {
          failAction(
            `This vault has only ${countLabel(level.n, 'dial')} — a mask over ${countLabel(level.n, 'item')} has no higher bit to set.`,
          );
        } else if (result.reason === 'alreadySet') {
          failAction(
            `Dial ${result.expected} is already lit, and OR is idempotent — adding an element twice changes nothing.`,
          );
        } else if (result.reason === 'notWanted') {
          failAction(
            `The target subset does not hold that item — OR in only its bits, or the mask overshoots.`,
          );
        } else if (result.reason === 'wrongCount') {
          failAction(
            `Not the size of this subset — count the lit dials: the popcount is ${result.expected}.`,
          );
        } else if (result.reason === 'notTyping') {
          failAction(
            'No digit to type on this op — a membership test answers with ↵ or -, and a submask walk steps with n.',
          );
        } else if (result.reason === 'noStep') {
          failAction('n only steps submasks with (sub − 1) & mask, and this op is not a walk.');
        } else if (result.reason === 'walkDone') {
          failAction(
            'The walk already reached 0 — the empty set is the last submask. Settle with ↵.',
          );
        } else if (result.reason === 'bitClear') {
          failAction(`${item} is not in this subset: the shifted bit reads 0. Say no with -.`);
        } else if (result.reason === 'bitSet') {
          failAction(`${item} is in this subset: the shifted bit reads 1. Claim it with ↵.`);
        } else if (result.reason === 'stillWalking') {
          failAction('Submasks are not finished until the register reads 0 — press n again.');
        } else if (result.reason === 'noReject') {
          failAction('A submask walk has nothing to reject — step it to 0 with n, then settle it.');
        } else if (result.reason === 'noVerdict') {
          failAction(
            'Nothing to claim here: a build settles itself once the register equals the target, and a popcount wants a typed digit.',
          );
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        finishLevel(
          spent,
          `Vault open — ${countLabel(level.ops.length, 'op')} answered, and every subset was just an integer.`,
        );
        return;
      }
      // `result.register` is the op the player just acted on; `result.state` may
      // already have advanced to the next one, so every line about the move made
      // reads the register, never the board.
      if (result.kind === 'next') {
        const of = op && op.kind === 'enumerate' ? op.mask : 0;
        setMessage(`sub = (sub − 1) & ${of} → ${result.register}, the next submask down.`);
      } else if (result.kind === 'digit') {
        setMessage(
          op?.kind === 'popcount'
            ? `${op.mask} holds ${countLabel(popcount(op.mask), 'item')} — popcount is the size of the set.`
            : `Register ${result.register} — OR set one bit and left every other item alone.`,
        );
      } else if (result.kind === 'yes') {
        setMessage(
          op?.kind === 'test'
            ? `Yes — ${item} is in ${op.mask}, proved by one shift and one &.`
            : 'Walk settled at 0 — every submask visited once, in decreasing order.',
        );
      } else {
        setMessage(
          op?.kind === 'test'
            ? `No — ${item} is not in ${op.mask}, and the shifted bit said so.`
            : 'Op settled.',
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
      // Digits are the only data the player types — dial numbers and popcount
      // answers — so every control lives on a key no answer can be.
      if (/^[1-9]$/.test(key)) {
        step({ kind: 'digit', digit: Number(key) });
      } else {
        switch (key) {
          case 'n':
            step({ kind: 'next' });
            break;
          case 'Enter':
          case ' ':
            step({ kind: 'yes' });
            break;
          case '-':
            step({ kind: 'no' });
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

  const value = useMemo<MaskGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      op: currentOp(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <MaskGame.Provider value={value}>{children}</MaskGame.Provider>;
}
