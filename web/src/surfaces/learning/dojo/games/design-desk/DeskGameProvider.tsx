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
  currentOp,
  isComplete,
  type DeskLevel,
  type DeskMove,
  type DeskOp,
  type DeskState,
} from './engine/desk';

export const DESK_GAME_ID = 'design-desk';

export type DeskGameContextValue = DojoGameContextValue<
  DeskLevel,
  {
    state: DeskState;
    op: DeskOp | null;
  }
>;

const DeskGame = createDojoGameContext<DeskGameContextValue>('useDeskGame', 'DeskGameProvider');

export const useDeskGame = DeskGame.useGame;
export const useDeskBoard = DeskGame.useBoard;

export function DeskGameProvider({
  children,
  gameId = DESK_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<DeskLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<DeskState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: DeskMove) => {
      const op = currentOp(level, state);
      const guest = op && op.kind !== 'vacancy' ? op.guest : null;
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const slotNo = result.slot != null ? result.slot + 1 : null;
        if (result.reason === 'occupied') {
          failAction(
            `Slot ${state.cursor + 1} already holds ${state.rooms[state.cursor]} — an arrival needs a free room, and the rule says slot ${slotNo}.`,
          );
        } else if (result.reason === 'notLowest') {
          failAction(
            `Free, but not lowest — slot ${slotNo} is open below. The invariant picks the room, never the clerk.`,
          );
        } else if (result.reason === 'deskFull') {
          failAction(`Every room is taken — a full desk turns ${guest} away with -.`);
        } else if (result.reason === 'roomOpen') {
          failAction(
            `Slot ${slotNo} is still free — the desk never turns a guest away while a room is open.`,
          );
        } else if (result.reason === 'wrongRoom') {
          failAction(
            slotNo === null
              ? `${guest} is not in this room — find the slot that actually holds them.`
              : `${guest} is not in this room — their key hangs at slot ${slotNo}.`,
          );
        } else if (result.reason === 'noTurnAway') {
          failAction(
            `${guest} is leaving, not arriving — walk to their room and check out with ↵.`,
          );
        } else if (result.reason === 'vacancyYes') {
          failAction(
            `Slot ${slotNo} is free — the structure says yes, so answer the vacancy call with ↵.`,
          );
        } else if (result.reason === 'vacancyNo') {
          failAction('No room is free — the only honest vacancy answer right now is -.');
        }
        return;
      }
      if (result.free) {
        // Walking the desk repositions the clerk without spending an action.
        setState(result.state);
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        finishLevel(spent, 'Shift over — the lowest-free invariant held through every call.');
        return;
      }
      if (result.settled === 'checkedIn') {
        setMessage(
          `${guest} checked into slot ${state.cursor + 1} — the lowest free room, as the contract demands.`,
        );
      } else if (result.settled === 'turnedAway') {
        setMessage(`${guest} turned away — a full desk has exactly one honest answer.`);
      } else if (result.settled === 'checkedOut') {
        setMessage(
          `Slot ${state.cursor + 1} is open again — the next arrival must take the lowest free room.`,
        );
      } else if (result.settled === 'vacancyOpen') {
        setMessage('Vacancy confirmed — the rooms themselves held the answer.');
      } else if (result.settled === 'vacancyFull') {
        setMessage('Full house confirmed — every slot is taken right now.');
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
        case 'ArrowLeft':
          step({ kind: 'left' });
          break;
        case 'ArrowRight':
          step({ kind: 'right' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'claim' });
          break;
        case '-':
          step({ kind: 'reject' });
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

  const value = useMemo<DeskGameContextValue>(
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

  return <DeskGame.Provider value={value}>{children}</DeskGame.Provider>;
}
