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
  mirrorPair,
  nextTile,
  type PressLevel,
  type PressMove,
  type PressOp,
  type PressState,
} from './engine/press';

export const PRESS_GAME_ID = 'string-scan';

export type PressGameContextValue = DojoGameContextValue<
  PressLevel,
  {
    state: PressState;
    op: PressOp | null;
    /** Tile the rle cursor faces next, or null past the end / during a mirror op. */
    tile: string | null;
    /** Pair under the two pointers, or null once they have met or crossed. */
    pair: { left: string; right: string } | null;
  }
>;

const PressGame = createDojoGameContext<PressGameContextValue>('usePressGame', 'PressGameProvider');

export const usePressGame = PressGame.useGame;
export const usePressBoard = PressGame.useBoard;

export function PressGameProvider({
  children,
  gameId = PRESS_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PressLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<PressState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: PressMove) => {
      const op = currentOp(level, state);
      const pair = mirrorPair(level, state);
      const run = state.run;
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'runBoundary') {
          failAction(
            `“${result.expected}” ahead is a different letter — a run ends at its boundary. Stamp ${run?.char}×${run?.count} with ↵ first.`,
          );
        } else if (result.reason === 'pastEnd') {
          failAction('No tiles left to absorb — stamp the final run with ↵ and the pass is done.');
        } else if (result.reason === 'splitRun') {
          failAction(
            `The next tile is still “${run?.char}” — stamping now would split the run. Absorb it with →.`,
          );
        } else if (result.reason === 'noPointers') {
          failAction(
            'This op stamps runs — there are no pointers to move. Absorb with →, stamp with ↵.',
          );
        } else if (result.reason === 'noCursor') {
          failAction('A mirror op has no stamping cursor — walk the two pointers with = and -.');
        } else if (result.reason === 'notEqual') {
          failAction(
            `“${pair?.left}” and “${pair?.right}” differ — that pair breaks the mirror. Record it with -.`,
          );
        } else if (result.reason === 'reallyEqual') {
          failAction(`Both pointers read “${pair?.left}” — the pair matches. Claim it with =.`);
        } else if (result.reason === 'crossed') {
          failAction('The pointers have met — every pair is checked. Give the verdict with ↵.');
        } else if (result.reason === 'stillChecking') {
          failAction(
            `Pairs remain — compare “${pair?.left}” against “${pair?.right}” before claiming anything.`,
          );
        } else if (result.reason === 'done') {
          failAction('The level is settled — nothing left under the press.');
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
          'Every op settled in one pass — a run or a pair of pointers was all the state it took.',
        );
        return;
      }
      if (result.kind === 'absorb') {
        setMessage(
          `Absorbed another “${run?.char}” — the open run is the only memory this pass keeps.`,
        );
      } else if (result.kind === 'settle' && result.stamped) {
        setMessage(
          `Stamped ${result.stamped.char}×${result.stamped.count} — the cursor never looks back.`,
        );
      } else if (result.kind === 'match') {
        setMessage('Pair matched — both pointers step inward, each tile touched once.');
      } else if (result.kind === 'mismatch') {
        setMessage(`${op?.text} — not a mirror, and one unequal pair was all the proof it took.`);
      } else {
        setMessage(`${op?.text} — a true mirror, proved without a reversed copy.`);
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
      // Gameplay never types letters — the tiles are data, so a–z stays free
      // and the controls live on keys no text can contain.
      switch (key) {
        case 'ArrowRight':
          step({ kind: 'absorb' });
          break;
        case '=':
          step({ kind: 'match' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'settle' });
          break;
        case '-':
          step({ kind: 'mismatch' });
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
  const pair = useMemo(() => mirrorPair(level, state), [level, state]);

  const value = useMemo<PressGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      op: currentOp(level, state),
      tile: nextTile(level, state),
      pair,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, pair, resetLevel, handleKey],
  );

  return <PressGame.Provider value={value}>{children}</PressGame.Provider>;
}
