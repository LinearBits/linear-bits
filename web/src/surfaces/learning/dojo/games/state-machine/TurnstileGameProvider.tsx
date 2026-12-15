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
  activeGate,
  applyMove,
  createState,
  currentSymbol,
  isComplete,
  occupiedGates,
  totalIn,
  type TurnstileLevel,
  type TurnstileMove,
  type TurnstileState,
} from './engine/turnstile';

export const TURNSTILE_GAME_ID = 'state-machine';

export type TurnstileGameContextValue = DojoGameContextValue<
  TurnstileLevel,
  {
    state: TurnstileState;
    /** Symbol being appended right now, or null once every step is folded. */
    symbol: string | null;
    /** Gate the player still has to answer for, or null in the answer phase. */
    gate: number | null;
    /** Gates holding travellers this step, lowest index first. */
    occupied: number[];
    total: number;
  }
>;

const TurnstileGame = createDojoGameContext<TurnstileGameContextValue>(
  'useTurnstileGame',
  'TurnstileGameProvider',
);

export const useTurnstileGame = TurnstileGame.useGame;
export const useTurnstileBoard = TurnstileGame.useBoard;

export function TurnstileGameProvider({
  children,
  gameId = TURNSTILE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<TurnstileLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<TurnstileState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: TurnstileMove) => {
      const symbol = currentSymbol(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'noGate') {
          failAction(
            `“${result.symbol}” has no gate out of ${result.gate} — the constraint forbids it, so that count is dropped with x.`,
          );
        } else if (result.reason === 'gateOpen') {
          failAction(
            `${result.gate} does have a gate on “${result.symbol}”: it leads to ${result.target}, so push the count through with f.`,
          );
        } else if (result.reason === 'notCounting') {
          const left = occupiedGates(state).length - state.cursor;
          failAction(
            `Gates first — ${countLabel(left, 'gate')} still to answer for on “${symbol}”. The total is typed only once every step is folded.`,
          );
        } else if (result.reason === 'notResolving') {
          failAction(
            'Every step is folded already; the station is only waiting for its total. Type it as digits, lowest digit first.',
          );
        } else if (result.reason === 'wrongDigit') {
          failAction(
            'The gates do not add up to that — count every gate, including the ones the constraint emptied.',
          );
        } else {
          failAction(
            'This station has settled — press ↵ for the next level, or r to run it again.',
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
          'Station settled — the counts never needed the record itself, only the gate each one was standing in.',
        );
        return;
      }
      if (result.kind === 'digit') {
        setMessage('Digit locked in — keep going, lowest digit first.');
      } else if (result.state.phase === 'answer') {
        setMessage(
          'Every step is folded — add the gates up and type the total, lowest digit first.',
        );
      } else if (result.state.step !== state.step) {
        setMessage(
          `Step folded — ${countLabel(totalIn(result.state), 'traveller')} carried into the next one.`,
        );
      } else if (result.kind === 'forward') {
        setMessage(`${countLabel(result.carried, 'traveller')} through to ${result.target}.`);
      } else {
        setMessage(
          `${countLabel(result.carried, 'traveller')} dropped — “${symbol}” has no gate out of there.`,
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
      // Digits are the answer the station is typed with, so no control may sit
      // on one — and the symbols are read off the marquee, never typed.
      if (/^[0-9]$/.test(key)) {
        step({ kind: 'digit', digit: Number(key) });
      } else {
        switch (key) {
          case 'f':
            step({ kind: 'forward' });
            break;
          case 'x':
            step({ kind: 'blocked' });
            break;
          case 'Enter':
          case ' ':
            // Nothing to settle mid-fold: swallowed so space cannot scroll the page.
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

  // Engine-derived only, so a refused key leaves the board view unchanged.
  const occupied = useMemo(() => occupiedGates(state), [state]);

  const value = useMemo<TurnstileGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      symbol: currentSymbol(level, state),
      gate: activeGate(state),
      occupied,
      total: totalIn(state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, occupied, resetLevel, handleKey],
  );

  return <TurnstileGame.Provider value={value}>{children}</TurnstileGame.Provider>;
}
