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
  currentNode,
  isComplete,
  nextNeighbour,
  type FaultLineLevel,
  type FaultLineMove,
  type FaultLinePending,
  type FaultLineState,
} from './engine/faultline';

export const FAULTLINE_GAME_ID = 'bridges';

export type FaultLineGameContextValue = DojoGameContextValue<
  FaultLineLevel,
  {
    state: FaultLineState;
    /** Cavern the crew is standing in. */
    node: number;
    /** Cavern on the other side of the tunnel under consideration, or null. */
    next: number | null;
    /** The climbed tunnel still waiting for a verdict, or null. */
    pending: FaultLinePending | null;
  }
>;

const FaultLineGame = createDojoGameContext<FaultLineGameContextValue>(
  'useFaultLineGame',
  'FaultLineGameProvider',
);

export const useFaultLineGame = FaultLineGame.useGame;
export const useFaultLineBoard = FaultLineGame.useBoard;

export function FaultLineGameProvider({
  children,
  gameId = FAULTLINE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<FaultLineLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<FaultLineState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: FaultLineMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const node = result.node ?? 0;
        const neighbour = result.neighbour ?? 0;
        if (result.reason === 'awaitingVerdict') {
          failAction(
            `You just climbed out of cavern ${node} into cavern ${neighbour} — call that tunnel before the survey moves on: ↵ for a fault line, - for safe.`,
          );
        } else if (result.reason === 'noVerdictPending') {
          failAction('Nothing to judge yet — a verdict only follows a tunnel you climbed with u.');
        } else if (result.reason === 'noNeighbourLeft') {
          failAction(`Cavern ${node} has no unchecked tunnels left — climb back out with u.`);
        } else if (result.reason === 'neighbourVisited') {
          failAction(
            state.disc[neighbour]! > state.disc[node]!
              ? `Cavern ${neighbour} was numbered after cavern ${node} and the survey has already finished it, so there is nothing left down there to enter — record that tunnel with b.`
              : `Cavern ${neighbour} was numbered before you got here, so that tunnel climbs back up, not down — record it with b.`,
          );
        } else if (result.reason === 'neighbourUnvisited') {
          failAction(
            `Nobody has ever entered cavern ${neighbour} — that tunnel is fresh, so descend into it with d.`,
          );
        } else if (result.reason === 'hasNeighbourLeft') {
          failAction(
            `Cavern ${node} still has a tunnel to cavern ${neighbour}; a cavern only unwinds once every one of its tunnels is checked.`,
          );
        } else if (result.reason === 'atRoot') {
          failAction(
            `Cavern ${node} is the mouth of the cave — there is no tunnel above it to climb back out through.`,
          );
        } else if (result.reason === 'notBridge') {
          failAction(
            `Cavern ${node} can still reach arrival ${result.low} from below, which is at or above cavern ${neighbour}’s own arrival of ${result.disc} — so the tunnel you just climbed is not the only way in.`,
          );
        } else if (result.reason === 'isBridge') {
          failAction(
            `Nothing under cavern ${node} reaches earlier than arrival ${result.low}, and cavern ${neighbour} arrived at ${result.disc} — that tunnel is the only way in.`,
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
          `Survey complete — ${countLabel(result.state.bridges.length, 'fault line')} among ${countLabel(level.edges.length, 'tunnel')}.`,
        );
        return;
      }
      if (result.kind === 'descend') {
        setMessage(
          `Entered cavern ${result.to} and stamped arrival ${result.mark} — its low-link starts as its own arrival.`,
        );
      } else if (result.kind === 'back') {
        // Both ends of a non-tree tunnel cost a b press. From the deeper cavern
        // it is a genuine climb and the low-link drops; from the shallower one
        // it points down at a cavern already finished, and min(low, disc) — with
        // low at or below this cavern's own arrival — provably cannot move.
        setMessage(
          state.disc[result.to]! > state.disc[result.from]!
            ? `Tunnel down to cavern ${result.to}, already surveyed: it arrived after cavern ${result.from}, so cavern ${result.from}’s low-link stays ${result.mark}.`
            : `Tunnel back up to cavern ${result.to}: cavern ${result.from} can now reach arrival ${result.mark}.`,
        );
      } else if (result.kind === 'unwind') {
        setMessage(
          `Climbed back to cavern ${result.to}. Cavern ${result.from} reached arrival ${result.mark} — now judge that tunnel.`,
        );
      } else if (result.bridge) {
        setMessage(
          `Fault line: nothing under cavern ${result.from} reaches past cavern ${result.to}, so that tunnel is the only way in.`,
        );
      } else {
        setMessage(
          `Safe: cavern ${result.from} reaches arrival ${result.mark} from below, so the cave stays whole without that tunnel.`,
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
        case 'd':
          step({ kind: 'descend' });
          break;
        case 'b':
          step({ kind: 'back' });
          break;
        case 'u':
          step({ kind: 'unwind' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'verdict', bridge: true });
          break;
        case '-':
          step({ kind: 'verdict', bridge: false });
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

  const value = useMemo<FaultLineGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      node: currentNode(state),
      next: state.done ? null : nextNeighbour(level, state),
      pending: state.pending,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <FaultLineGame.Provider value={value}>{children}</FaultLineGame.Provider>;
}
