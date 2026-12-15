import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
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
import { playDojoSwap } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  claimValidity,
  createState,
  crossed,
  moveValidity,
  noPairValidity,
  sumAt,
  type PincerLevel,
  type PincerState,
  type PointerKey,
} from './engine/pincer';

export const PINCER_GAME_ID = 'two-pointers';

export type PincerGameContextValue = DojoGameContextValue<
  PincerLevel,
  {
    state: PincerState;
    sum: number;
    crossed: boolean;
    foundPair: boolean;
    history: PincerState[];
    historyIndex: number;
    canUndo: boolean;
    canRedo: boolean;
    undo: () => void;
    redo: () => void;
    movePointer: (key: PointerKey) => void;
    claimPair: () => void;
    declareNoPair: () => void;
  }
>;

const PincerGame = createDojoGameContext<PincerGameContextValue>(
  'usePincerGame',
  'PincerGameProvider',
);

export const usePincerGame = PincerGame.useGame;
export const usePincerBoard = PincerGame.useBoard;

export function PincerGameProvider({
  children,
  gameId = PINCER_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PincerLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<PincerState>(levelId, () => createState(level));
  const [foundPair, setFoundPair] = useLevelScopedState(levelId, () => false);
  const [history, setHistory] = useLevelScopedState<PincerState[]>(levelId, () => [
    createState(level),
  ]);
  const [historyIndex, setHistoryIndex] = useLevelScopedState(levelId, () => 0);

  const resetLevel = useCallback(() => {
    resetShell();
    const initial = createState(level);
    setState(initial);
    setHistory([initial]);
    setHistoryIndex(0);
    setFoundPair(false);
  }, [level, resetShell, setFoundPair, setHistory, setHistoryIndex, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const vals = level.values;
  const sum = sumAt(level, state);
  const met = crossed(state);

  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const movePointer = useCallback(
    (key: PointerKey) => {
      const result = moveValidity(level, state, key);
      if (!result.ok) {
        if (result.reason === 'crossed') {
          failAction(
            `L and R have met at index ${state.l} — every element is ruled out. Declare no pair with x.`,
          );
        } else if (result.reason === 'needClaim') {
          failAction(
            `${vals[state.l]} + ${vals[state.r]} = ${level.target} — that IS the target. Claim the pair with Enter, don't walk past it.`,
          );
        } else if (key === 'l') {
          failAction(
            `${vals[state.l]} + ${vals[state.r]} = ${sum} > ${level.target} — the right value ${vals[state.r]} is too big; walk R left with h.`,
          );
        } else {
          failAction(
            `${vals[state.l]} + ${vals[state.r]} = ${sum} < ${level.target} — the left value ${vals[state.l]} is too small; walk L right with l.`,
          );
        }
        return;
      }
      const nextState = result.state;
      const nextHistory = history.slice(0, historyIndex + 1).concat(nextState);
      setHistory(nextHistory);
      setHistoryIndex(nextHistory.length - 1);
      // Relative, never the history length: a refused move already cost an
      // action, and resetting the count to the step index refunded it.
      setActions((a) => a + 1);
      setState(nextState);
      setError(false);
      playDojoSwap();
      if (key === 'l') {
        setMessage(
          `${sum} < ${level.target} — ${vals[state.l]} can't pair with anything ≤ ${vals[state.r]}; ruled out.`,
        );
      } else {
        setMessage(
          `${sum} > ${level.target} — ${vals[state.r]} overshoots with anything ≥ ${vals[state.l]}; ruled out.`,
        );
      }
    },
    [
      failAction,
      history,
      historyIndex,
      level,
      setActions,
      setError,
      setHistory,
      setHistoryIndex,
      setMessage,
      setState,
      state,
      sum,
      vals,
    ],
  );

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    const targetIdx = historyIndex - 1;
    const prevState = history[targetIdx]!;
    setHistoryIndex(targetIdx);
    setState(prevState);
    setActions((a) => a - 1);
    setError(false);
    setMessage(`Step back to move ${targetIdx}`);
    playDojoSwap();
  }, [history, historyIndex, setActions, setError, setHistoryIndex, setMessage, setState]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const targetIdx = historyIndex + 1;
    const nextState = history[targetIdx]!;
    setHistoryIndex(targetIdx);
    setState(nextState);
    setActions((a) => a + 1);
    setError(false);
    setMessage(`Step forward to move ${targetIdx}`);
    playDojoSwap();
  }, [history, historyIndex, setActions, setError, setHistoryIndex, setMessage, setState]);

  const claimPair = useCallback(() => {
    const result = claimValidity(level, state);
    if (!result.ok) {
      if (result.reason === 'crossed') {
        failAction(
          'The pointers have met — there is no pair under them to claim. Declare no pair with x.',
        );
      } else if (result.reason === 'tooSmall') {
        failAction(
          `${vals[state.l]} + ${vals[state.r]} = ${sum} < ${level.target} — not the pair; the sum falls short. Walk L right with l.`,
        );
      } else {
        failAction(
          `${vals[state.l]} + ${vals[state.r]} = ${sum} > ${level.target} — not the pair; the sum overshoots. Walk R left with h.`,
        );
      }
      return;
    }
    const spent = actionsRef.current + 1;
    setFoundPair(true);
    setError(false);
    setActions(spent);
    finishLevel(spent, `${vals[state.l]} + ${vals[state.r]} = ${level.target} — pair claimed!`);
  }, [failAction, finishLevel, level, setActions, setError, setFoundPair, state, sum, vals]);

  const declareNoPair = useCallback(() => {
    const result = noPairValidity(level, state);
    if (!result.ok) {
      if (result.reason === 'pairHere') {
        failAction(
          `${vals[state.l]} + ${vals[state.r]} = ${level.target} — the pair is right under your pointers! Claim it with Enter.`,
        );
      } else {
        failAction(
          `Too early — L is on ${vals[state.l]} and R is on ${vals[state.r]} with elements still between them. Keep squeezing until they meet.`,
        );
      }
      return;
    }
    const spent = actionsRef.current + 1;
    setError(false);
    setActions(spent);
    finishLevel(spent, 'The pointers met — no pair exists, and one pass proved it.');
  }, [failAction, finishLevel, level, setActions, setError, state, vals]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      // While the intro card is up, Enter/Space activate its focused
      // "Start level" button — never claimPair, which would burn an action.
      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      switch (key) {
        case 'l':
          movePointer('l');
          break;
        case 'h':
          movePointer('h');
          break;
        case 'ArrowLeft':
        case 'u':
          undo();
          break;
        case 'ArrowRight':
          redo();
          break;
        case 'Enter':
        case ' ':
          claimPair();
          break;
        case 'x':
          declareNoPair();
          break;
        case 'r':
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
      claimPair,
      complete,
      declareNoPair,
      handleCompleteKey,
      movePointer,
      redo,
      resetLevel,
      setShowIntro,
      showIntro,
      stepLevel,
      undo,
    ],
  );

  const value = useMemo<PincerGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      sum,
      crossed: met,
      foundPair,
      history,
      historyIndex,
      canUndo: historyIndex > 0,
      canRedo: historyIndex < history.length - 1,
      undo,
      redo,
      movePointer,
      claimPair,
      declareNoPair,
      resetLevel,
      handleKey,
    }),
    [
      shell,
      levelSet,
      gameId,
      state,
      sum,
      met,
      foundPair,
      history,
      historyIndex,
      undo,
      redo,
      movePointer,
      claimPair,
      declareNoPair,
      resetLevel,
      handleKey,
    ],
  );

  return <PincerGame.Provider value={value}>{children}</PincerGame.Provider>;
}
