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
  isComplete,
  type ChainLevel,
  type ChainMove,
  type ChainState,
  type ReversePhase,
} from './engine/chain';

export const CHAIN_GAME_ID = 'linked-list';

export const REVERSE_KEYS: [string, string][] = [
  ['n', 'save next — before anything else'],
  ['w', 'wire curr backwards to prev'],
  ['p', 'walk prev forward to curr'],
  ['c', 'walk curr forward to the saved node'],
  ['r', 'restart the level'],
];

export const CYCLE_KEYS: [string, string][] = [
  ['s', 'slow hops one node'],
  ['f', 'fast hops two nodes'],
  ['↵', 'declare the cycle — only once they meet'],
  ['x', 'declare no cycle — only once fast runs off'],
  ['r', 'restart the level'],
];

const PHASE_HINT: Record<ReversePhase, string> = {
  save: 'save next (n)',
  rewire: 'wire curr → prev (w)',
  movePrev: 'prev = curr (p)',
  moveCurr: 'curr = saved (c)',
};

export function keyLegendFor(level: ChainLevel): [string, string][] {
  return level.mode === 'reverse' ? REVERSE_KEYS : CYCLE_KEYS;
}

export type ChainGameContextValue = DojoGameContextValue<
  ChainLevel,
  {
    state: ChainState;
    /** The step the loop is waiting for, in words. */
    hint: string;
  }
>;

const ChainGame = createDojoGameContext<ChainGameContextValue>('useChainGame', 'ChainGameProvider');

export const useChainGame = ChainGame.useGame;
export const useChainBoard = ChainGame.useBoard;

export function ChainGameProvider({
  children,
  gameId = CHAIN_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ChainLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<ChainState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: ChainMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'wrongMode') {
          failAction(
            level.mode === 'reverse'
              ? 'This list is being reversed — n, w, p, c are the four beats.'
              : 'This list is being chased — s hops slow, f hops fast.',
          );
        } else if (result.reason === 'wrongPhase') {
          failAction(
            state.mode === 'reverse'
              ? `Out of order — the loop is waiting to ${PHASE_HINT[state.phase]}. Rewire before saving and the rest of the list has nothing pointing at it.`
              : state.phase === 'slow'
                ? 'Slow hops first — a round is slow once, then fast twice.'
                : 'Fast hops now — the round is only over once both pointers moved.',
          );
        } else if (result.reason === 'notMet') {
          failAction('The pointers have not met yet — keep running the rounds.');
        } else if (result.reason === 'stillRunning') {
          failAction('Fast is still on the list — no cycle is proven until it runs off the end.');
        } else if (result.reason === 'offList') {
          failAction('That pointer is off the list — there is nothing left to hop to.');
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
          result.state.mode === 'reverse'
            ? 'Reversed — every pointer now aims at the node behind it.'
            : result.state.verdict === 'cycle'
              ? 'Caught it: slow and fast landed on the same node, so the list loops.'
              : 'Proved it: fast ran off the end, so this list has no cycle.',
        );
        return;
      }
      if (result.state.mode === 'reverse') {
        setMessage(
          result.kind === 'save'
            ? 'Saved next — the rest of the list is safe now.'
            : result.kind === 'rewire'
              ? 'Wired backwards — this node points at prev.'
              : result.kind === 'movePrev'
                ? 'prev walked forward.'
                : 'curr walked forward — next pass.',
        );
        return;
      }
      setMessage(result.kind === 'slow' ? 'Slow hopped one.' : 'Fast hopped two.');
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
        case 'n':
          step('save');
          break;
        case 'w':
          step('rewire');
          break;
        case 'p':
          step('movePrev');
          break;
        case 'c':
          step('moveCurr');
          break;
        case 's':
          step('slow');
          break;
        case 'f':
          step('fast');
          break;
        case 'Enter':
        case ' ':
          step('declareCycle');
          break;
        case 'x':
          step('declareNone');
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
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const hint =
    state.mode === 'reverse'
      ? PHASE_HINT[state.phase]
      : state.met
        ? 'declare the cycle (↵)'
        : state.fast === null
          ? 'declare no cycle (x)'
          : state.phase === 'slow'
            ? 'slow hops one (s)'
            : 'fast hops two (f)';

  const value = useMemo<ChainGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      hint,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, hint, resetLevel, handleKey],
  );

  return <ChainGame.Provider value={value}>{children}</ChainGame.Provider>;
}
