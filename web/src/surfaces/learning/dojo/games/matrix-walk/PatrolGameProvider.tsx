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
  type PatrolDir,
  type PatrolLevel,
  type PatrolMove,
  type PatrolState,
  type PatrolWhy,
} from './engine/patrol';

export const PATROL_GAME_ID = 'matrix-walk';

const ARROW: Record<PatrolDir, string> = { up: '↑', down: '↓', left: '←', right: '→' };

/** What a correct step just proved — the law, narrated move by move. */
const STEP_NOTES: Record<PatrolWhy, string> = {
  run: 'Straight down the row — a snake row is a free ride until the wall.',
  drop: 'Dropped a row and reversed — that fold is the whole snake.',
  straight: 'Straight ahead — the spiral never turns without a reason.',
  turnWall: 'Turned clockwise at the wall — bounds are the first turn condition.',
  turnStamped: 'Turned clockwise at your own trail — visited is the second turn condition.',
  climb: 'Climbing the up-right run — mid-run, the diagonal never bounces.',
  slide: 'Sliding the down-left run — mid-run, the diagonal never bounces.',
  bounce: 'Bounced off the edge — a finished run always starts the next one.',
};

/** Why the law rejects a wrong arrow HERE — each reason teaches the turn rule. */
function wrongStepNote(reason: 'offBoard' | 'stamped' | 'notNext', why: PatrolWhy, key: string) {
  if (reason === 'offBoard') {
    return `That step leaves the floor — the route never walks off the tiles. The law says ${key}.`;
  }
  if (reason === 'stamped') {
    return `That tile is already stamped — the route never visits a tile twice. The law says ${key}.`;
  }
  switch (why) {
    case 'run':
      return `The snake finishes its row before anything else — keep running with ${key}.`;
    case 'drop':
      return `This row is done — the snake drops one row with ${key} and reverses.`;
    case 'straight':
      return `Nothing blocks the way ahead, so the spiral does not turn — keep going ${key}.`;
    case 'turnWall':
      return `The floor ends ahead — the spiral turns clockwise here: ${key}.`;
    case 'turnStamped':
      return `The tile ahead is already stamped, and the spiral treats its trail like a wall — turn clockwise: ${key}.`;
    case 'climb':
      return `Still mid-run — ${key} climbs the up-right diagonal one more step.`;
    case 'slide':
      return `Still mid-run — ${key} slides the down-left diagonal one more step.`;
    case 'bounce':
      return `The run just hit an edge — bounce straight with ${key} to start the next run.`;
  }
}

export type PatrolGameContextValue = DojoGameContextValue<
  PatrolLevel,
  {
    state: PatrolState;
  }
>;

const PatrolGame = createDojoGameContext<PatrolGameContextValue>(
  'usePatrolGame',
  'PatrolGameProvider',
);

export const usePatrolGame = PatrolGame.useGame;
export const usePatrolBoard = PatrolGame.useBoard;

export function PatrolGameProvider({
  children,
  gameId = PATROL_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PatrolLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<PatrolState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: PatrolMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason !== 'done') {
          failAction(wrongStepNote(result.reason, result.why, ARROW[result.expected]));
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
          'Every tile stamped in the one order the law allows — the route was a proof, not a wander.',
        );
        return;
      }
      setMessage(STEP_NOTES[result.why]);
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
      // The arrows ARE the gameplay data, so every control lives on other keys.
      switch (key) {
        case 'ArrowUp':
          step({ kind: 'step', dir: 'up' });
          break;
        case 'ArrowDown':
          step({ kind: 'step', dir: 'down' });
          break;
        case 'ArrowLeft':
          step({ kind: 'step', dir: 'left' });
          break;
        case 'ArrowRight':
          step({ kind: 'step', dir: 'right' });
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

  const value = useMemo<PatrolGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, resetLevel, handleKey],
  );

  return <PatrolGame.Provider value={value}>{children}</PatrolGame.Provider>;
}
