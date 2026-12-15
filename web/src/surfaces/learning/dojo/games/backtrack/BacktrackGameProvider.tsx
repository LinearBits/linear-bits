import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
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
import { playDojoError, playDojoMelody, playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  activeRow,
  createState,
  isComplete,
  isDeadEnd,
  placeQueen,
  undoQueen,
  type QueensLevel,
  type QueensState,
} from './engine/queens';

export const BACKTRACK_GAME_ID = 'backtrack';

/**
 * `resetLevel` is omitted from the shared shape and restated: this board's
 * reset takes a flag that keeps the hint open across a restart, which the
 * shell's plain `() => void` has no room for.
 */
export type BacktrackGameContextValue = Omit<DojoGameContextValue<QueensLevel>, 'resetLevel'> & {
  state: QueensState;
  cursorCol: number;
  activeRow: number | null;
  deadEnd: boolean;
  showHint: boolean;
  resetLevel: (keepHint?: boolean) => void;
};

const BacktrackGame = createDojoGameContext<BacktrackGameContextValue>(
  'useBacktrackGame',
  'BacktrackGameProvider',
);

export const useBacktrackGame = BacktrackGame.useGame;
export const useBacktrackBoard = BacktrackGame.useBoard;

export function BacktrackGameProvider({
  children,
  gameId = BACKTRACK_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<QueensLevel> & { children: ReactNode }) {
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
    setShowIntro,
    triggerShake,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [state, setState] = useLevelScopedState<QueensState>(levelId, () => createState(level));
  const [cursorCol, setCursorCol] = useLevelScopedState(levelId, () => 0);
  const [showHint, setShowHint] = useState(false);

  const resetLevel = useCallback(
    (keepHint = false) => {
      resetShell();
      setState(createState(level));
      setCursorCol(0);
      if (!keepHint) setShowHint(false);
    },
    [level, resetShell, setCursorCol, setState],
  );

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const row = activeRow(state);
  const deadEnd = !complete && isDeadEnd(state);

  const moveCursor = useCallback(
    (delta: number) => {
      setCursorCol((c) => (((c + delta) % level.n) + level.n) % level.n);
      setMessage(undefined);
      setError(false);
    },
    [level.n, setCursorCol, setError, setMessage],
  );

  const place = useCallback(() => {
    const result = placeQueen(state, cursorCol);
    if (!result.ok) {
      // Rejected placements cost an action here like everywhere else in the dojo.
      // Hand-rolling the failure path skipped that, so brute-forcing every square
      // earned the same stars as solving the level cleanly.
      if (result.reason === 'attacked' && result.attacker) {
        const [qr, qc] = result.attacker;
        const via = qc === cursorCol ? 'column' : 'diagonal';
        failAction(`Attacked — the queen on row ${qr + 1} sees this ${via}.`);
      } else {
        failAction('Cursed square — no queen may stand on ✕.');
      }
      return;
    }
    playDojoTone(result.row);
    setState(result.state);
    setError(false);
    const spent = actions + 1;
    setActions(spent);
    if (isComplete(result.state)) {
      finishLevel(spent, undefined);
    } else {
      setMessage(undefined);
    }
  }, [
    actions,
    cursorCol,
    failAction,
    finishLevel,
    setActions,
    setError,
    setMessage,
    setState,
    state,
  ]);

  const undo = useCallback(() => {
    const result = undoQueen(state);
    if (!result.ok) {
      playDojoError();
      triggerShake();
      setError(true);
      setMessage(
        result.reason === 'prePlaced'
          ? 'Those queens belong to the court — only your own can be undone.'
          : 'Nothing to undo yet — place a queen first.',
      );
      return;
    }
    playDojoMelody([2, 0], 0.07);
    setState(result.state);
    setCursorCol(result.removed[1]);
    setActions((a) => a + 1);
    setError(false);
    setMessage(`Backtracked — row ${result.removed[0] + 1} is open again. Try the next column.`);
  }, [setActions, setCursorCol, setError, setMessage, setState, state, triggerShake]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      switch (key) {
        case 'h':
        case 'ArrowLeft':
          moveCursor(-1);
          break;
        case 'l':
        case 'ArrowRight':
          moveCursor(1);
          break;
        case 'j':
        case 'Enter':
        case ' ':
          place();
          break;
        case 'u':
        case 'Backspace':
          undo();
          break;
        case 'r':
          resetLevel();
          break;
        case 'Escape':
          resetLevel(true);
          break;
        case '?':
          setShowHint((h) => !h);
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
    [complete, handleCompleteKey, moveCursor, place, resetLevel, setShowIntro, stepLevel, undo],
  );

  const value = useMemo<BacktrackGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      cursorCol,
      activeRow: row,
      deadEnd,
      showHint,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, cursorCol, row, deadEnd, showHint, resetLevel, handleKey],
  );

  return <BacktrackGame.Provider value={value}>{children}</BacktrackGame.Provider>;
}
