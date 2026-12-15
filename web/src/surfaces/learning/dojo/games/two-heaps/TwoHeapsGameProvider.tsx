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
  arrival,
  createState,
  isComplete,
  owedCross,
  wantedLeft,
  type SeesawChip,
  type SeesawCross,
  type SeesawLevel,
  type SeesawMove,
  type SeesawState,
} from './engine/seesaw';

export const SEESAW_GAME_ID = 'two-heaps';

/** What each side is called in the copy, per recipe. */
export function sideNames(level: SeesawLevel): { left: string; right: string; read: string } {
  return level.policy === 'rank'
    ? { left: 'ranked side', right: 'pool', read: 'Get' }
    : { left: 'low half', right: 'high half', read: 'median' };
}

const CROSS_KEY: Record<SeesawCross, string> = { crossRight: 'x', crossLeft: 'z' };

export type TwoHeapsGameContextValue = DojoGameContextValue<
  SeesawLevel,
  {
    state: SeesawState;
    /** The chip on the conveyor, or null while a read is up. */
    chip: SeesawChip | null;
    /** The cross the recipe owes before anything else, or null when settled. */
    owed: SeesawCross | null;
    /** How many reads the level scripts in total. */
    readCount: number;
  }
>;

const TwoHeapsGame = createDojoGameContext<TwoHeapsGameContextValue>(
  'useTwoHeapsGame',
  'TwoHeapsGameProvider',
);

export const useTwoHeapsGame = TwoHeapsGame.useGame;
export const useTwoHeapsBoard = TwoHeapsGame.useBoard;

export function TwoHeapsGameProvider({
  children,
  gameId = SEESAW_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SeesawLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<SeesawState>(levelId, () => createState(level));
  const readCount = useMemo(() => level.ops.filter((op) => op.kind === 'read').length, [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: SeesawMove) => {
      const names = sideNames(level);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'done') {
          failAction('The level is settled — ↵ takes the next one.');
        } else if (result.reason === 'noArrival') {
          failAction(
            `Nothing is on the conveyor — the board is asking for the ${names.read}. Read it with ↵.`,
          );
        } else if (result.reason === 'crossOwed') {
          failAction(
            result.owed === 'crossRight'
              ? level.policy === 'lowFirst'
                ? 'The recipe hands the low root across after every push — cross it right with x before anything else.'
                : level.policy === 'rank'
                  ? `The ${names.left} holds one more than it should — cross its worst (the root) to the ${names.right} with x first.`
                  : 'The low half is two ahead — cross its root right with x before you push or read.'
              : level.policy === 'rank'
                ? state.gets > 0
                  ? `A Get admits the best remaining candidate — cross the ${names.right} root left with z before anything else.`
                  : `The ${names.left} is short of its next rank — bring the best of the ${names.right} across with z before anything else.`
                : 'The high half is ahead — cross its root back left with z before you push or read.',
          );
        } else if (result.reason === 'belongsHigh') {
          failAction(
            level.policy === 'rank'
              ? `${result.chip!.label} ranks below ${result.root!.label}, the best of the ${names.right}, so it cannot sit in the ${names.left} — push it right with l.`
              : `${result.chip!.label} is above the ${names.right} root ${result.root!.label}, so it cannot sit in the ${names.left} — push it right with l.`,
          );
        } else if (result.reason === 'aboveLowRoot') {
          failAction(
            `${result.chip!.label} is above the ${names.left} root ${result.root!.label}, and this recipe seats anything bigger than that root on the right — push it right with l.`,
          );
        } else if (result.reason === 'belongsLow') {
          failAction(
            level.policy === 'rank'
              ? `${result.chip!.label} outranks ${result.root!.label}, the worst of the ${names.left}, so it cannot sit in the ${names.right} — push it left with h.`
              : `${result.chip!.label} is at most the ${names.left} root ${result.root!.label}, so it cannot sit in the ${names.right} — push it left with h.`,
          );
        } else if (result.reason === 'lowFirstOnly') {
          failAction(
            'This recipe never compares on the way in: every chip enters the low half with h, then its root is handed across with x.',
          );
        } else if (result.reason === 'lowEmpty') {
          failAction(`The ${names.left} is empty — there is no root to cross right.`);
        } else if (result.reason === 'highEmpty') {
          failAction(`The ${names.right} is empty — there is no root to cross left.`);
        } else if (result.reason === 'crossNotOwed') {
          failAction(
            result.owed
              ? `That cross goes the wrong way — the board owes ${CROSS_KEY[result.owed]} (${result.owed === 'crossRight' ? 'left root to the right' : 'right root to the left'}).`
              : level.policy === 'rank'
                ? `The ${names.left} already holds exactly ${countLabel(wantedLeft(state), 'chip')} — no cross is owed. Push the next chip or read with ↵.`
                : 'The sizes are already within one — no cross is owed. Push the next chip or read with ↵.',
          );
        } else if (result.reason === 'arrivalWaiting') {
          failAction(
            `${result.chip!.label} is still on the conveyor — seat it ${level.policy === 'lowFirst' ? 'low with h' : 'with h or l'} before the board can answer.`,
          );
        } else if (result.reason === 'nothingToRead') {
          failAction('Both sides are empty — nothing to read yet.');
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
          level.policy === 'rank'
            ? `${countLabel(next.answers.length, 'Get')} answered from the boundary for ${countLabel(spent, 'action')} against par ${level.par}.`
            : `${countLabel(next.answers.length, 'median')} read off the roots for ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      const owed = owedCross(level, next);
      if (result.kind === 'pushLow' || result.kind === 'pushHigh') {
        const side = result.kind === 'pushLow' ? names.left : names.right;
        // rank: a chip only has to beat the pool root to be legal here, so say
        // which it did — and name the chip the owed cross will actually evict.
        const boundary = state.low[0];
        const evicted = next.low[0];
        setMessage(
          owed === 'crossRight'
            ? level.policy === 'lowFirst'
              ? `${result.chip!.label} entered the low half — now hand its root across with x.`
              : level.policy === 'rank'
                ? boundary && result.chip!.key >= boundary.key
                  ? `${result.chip!.label} does not outrank the boundary ${boundary.label}, and the ${side} is now one over — so ${evicted ? evicted.label : 'its worst'} crosses back to the ${names.right} with x.`
                  : `${result.chip!.label} outranks the boundary and seated in the ${side} — one too many there, so its worst (${evicted ? evicted.label : 'the root'}) crosses right with x.`
                : `${result.chip!.label} seated in the ${side} — the low half is two ahead, so its root crosses right with x.`
            : owed === 'crossLeft'
              ? `${result.chip!.label} seated in the ${side} — the ${names.right} is ahead, so its root crosses back with z.`
              : `${result.chip!.label} seated in the ${side} — sizes are fine, nothing to cross.`,
        );
      } else if (result.kind === 'crossRight' || result.kind === 'crossLeft') {
        const to = result.kind === 'crossRight' ? names.right : names.left;
        setMessage(
          owed === 'crossLeft'
            ? `${result.chip!.label} crossed to the ${to} — the ${names.right} is ahead now, so its root comes back with z.`
            : owed === 'crossRight'
              ? `${result.chip!.label} crossed to the ${to} — the ${names.left} is still one over, so its root crosses right with x.`
              : level.policy === 'rank'
                ? `${result.chip!.label} crossed to the ${to} — the ${names.left} is whole again: the top ${wantedLeft(next)} ranks of everything seen so far.`
                : `${result.chip!.label} crossed to the ${to} — the beam is level again.`,
        );
      } else {
        setMessage(
          level.policy === 'rank'
            ? `Get answered ${result.answer} — the boundary stays put; admit the best of the pool with z.`
            : `Median ${result.answer} — read straight off the roots.`,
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
        case 'h':
          step({ kind: 'pushLow' });
          break;
        case 'l':
          step({ kind: 'pushHigh' });
          break;
        case 'x':
        case '>':
        case 'ArrowRight':
          step({ kind: 'crossRight' });
          break;
        case 'z':
        case '<':
        case 'ArrowLeft':
          step({ kind: 'crossLeft' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'read' });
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

  const value = useMemo<TwoHeapsGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      chip: arrival(level, state),
      owed: owedCross(level, state),
      readCount,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, readCount, resetLevel, handleKey],
  );

  return <TwoHeapsGame.Provider value={value}>{children}</TwoHeapsGame.Provider>;
}
