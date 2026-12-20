import { useCallback, type ReactNode } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useDojoGameKeys } from '@/surfaces/learning/dojo/ui/useDojoGameKeys';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  applyMove,
  createState,
  isComplete,
  nextMove,
  type GlideLevel,
  type GlideMove,
  type GlideMoveKind,
  type GlideState,
} from './engine/glide';

export const GLIDE_GAME_ID = 'deque';

export type GlideGameContextValue = DojoGameContextValue<
  GlideLevel,
  {
    state: GlideState;
    /** The move the textbook sweep would make next, or null once it is done. */
    hint: GlideMoveKind | null;
  }
>;

const GlideGame = createDojoGameContext<GlideGameContextValue>('useGlideGame', 'GlideGameProvider');

export const useGlideGame = GlideGame.useGame;
export const useGlideBoard = GlideGame.useBoard;

export function GlideGameProvider({
  children,
  gameId = GLIDE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<GlideLevel> & { children: ReactNode }) {
  const shell = useDojoGameShell({ gameId, levels: levelList });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    failAction,
    finishLevel,
    resetShell,
  } = shell;

  const [state, setState] = useLevelScopedState<GlideState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  const step = useCallback(
    (move: GlideMove) => {
      const at = state.at;
      const incoming = level.values[at];
      const back = state.deque[state.deque.length - 1];
      const front = state.deque[0];
      const start = at - level.width + 1;
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'popFirst') {
          failAction(
            `The deque must fall from front to back — ${level.values[back!]} at the back cannot survive the ${incoming} arriving behind it. Drop it with p.`,
          );
        } else if (result.reason === 'backIsBigger') {
          failAction(
            `The back still holds ${level.values[back!]}, above the incoming ${incoming} — it can lead a window after this one, so it stays. Admit with i.`,
          );
        } else if (result.reason === 'dequeEmpty') {
          failAction(
            `Nothing is queued behind index ${at} yet, so there is no back to drop. Admit it with i.`,
          );
        } else if (result.reason === 'popDone') {
          failAction(`Index ${at} is already at the back — the popping for this step is over.`);
        } else if (result.reason === 'alreadyIn') {
          failAction(`Index ${at} is already queued — each index is admitted exactly once.`);
        } else if (result.reason === 'admitFirst') {
          failAction(
            `Index ${at} has not joined the deque yet — admit it with i before you touch the front.`,
          );
        } else if (result.reason === 'frontIsFresh') {
          failAction(
            `Front index ${front} is still inside the window ${start}–${at}, so nothing has expired.`,
          );
        } else if (result.reason === 'expireFirst') {
          failAction(
            `Front index ${front} slid out behind the window ${start}–${at} — expire it with e before reporting.`,
          );
        } else if (result.reason === 'windowNotFull') {
          failAction(
            `The window covers ${countLabel(level.width, 'value')} and the sweep has only reached index ${at} — nothing to report yet.`,
          );
        } else if (result.reason === 'done') {
          failAction('The runway is swept — press ↵ for the next level.');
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
          `Sweep done — ${countLabel(result.state.answers.length, 'window')} answered, and every index was admitted once and dropped at most once.`,
        );
        return;
      }
      if (result.kind === 'pop') {
        setMessage(
          `${result.value} leaves the back — it can never lead again with ${incoming} sitting behind it.`,
        );
      } else if (result.kind === 'admit') {
        setMessage(
          `Index ${result.index} joins the back — the deque now holds ${countLabel(result.state.deque.length, 'candidate')}.`,
        );
      } else if (result.kind === 'expire') {
        setMessage(
          `Index ${result.index} slid out of the window — dropped from the front, not beaten.`,
        );
      } else {
        setMessage(`Window ${start}–${at} answers ${result.value}, read straight off the front.`);
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const handleKey = useDojoGameKeys(shell, resetLevel, (key) => {
    // The player never types a value, so plain letters are free for controls.
    switch (key) {
      case 'p':
        step({ kind: 'pop' });
        break;
      case 'i':
        step({ kind: 'admit' });
        break;
      case 'e':
        step({ kind: 'expire' });
        break;
      case 'Enter':
      case ' ':
        step({ kind: 'report' });
        break;
      default:
        return false;
    }
    return true;
  });

  return (
    <GlideGame.Provider
      value={{
        ...shell,
        state,
        hint: nextMove(level, state),
        resetLevel,
        handleKey,
      }}
    >
      {children}
    </GlideGame.Provider>
  );
}
