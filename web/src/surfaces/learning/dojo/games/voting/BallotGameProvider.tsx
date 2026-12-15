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
  currentBallot,
  isComplete,
  type BallotLevel,
  type BallotMove,
  type BallotState,
} from './engine/ballot';

export const BALLOT_GAME_ID = 'voting';

export type BallotGameContextValue = DojoGameContextValue<
  BallotLevel,
  {
    state: BallotState;
    /** Party on the ballot currently up, or null once the count is settled. */
    ballot: string | null;
  }
>;

const BallotGame = createDojoGameContext<BallotGameContextValue>(
  'useBallotGame',
  'BallotGameProvider',
);

export const useBallotGame = BallotGame.useGame;
export const useBallotBoard = BallotGame.useBoard;

export function BallotGameProvider({
  children,
  gameId = BALLOT_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<BallotLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<BallotState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: BallotMove) => {
      const ballot = currentBallot(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'counterHolds') {
          failAction(
            `The dial still holds ${state.counter} for “${state.candidate}” — you only adopt when it reads zero. A matching ballot supports (+), a differing one cancels (-).`,
          );
        } else if (result.reason === 'counterEmpty') {
          failAction(
            `The dial reads zero, so nobody holds the card — when the counter is empty you adopt. Take “${ballot}” with ↵.`,
          );
        } else if (result.reason === 'notMatching') {
          failAction(
            `“${ballot}” is not the card’s “${state.candidate}” — a differing ballot cancels one supporter. Press -.`,
          );
        } else if (result.reason === 'matching') {
          failAction(
            `“${ballot}” is the candidate itself — a matching ballot supports, it never cancels. Press +.`,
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
        // The count auto-settles after the last ballot: the survivor is the majority.
        // "At most one": with three parties a cancel can burn two rival
        // ballots and none of the majority's — the claim must not say "paired".
        finishLevel(
          spent,
          `“${result.state.candidate}” survives the count — every cancel spent at most one of its ballots, and it has more ballots than all rivals combined, so it can never be erased.`,
        );
        return;
      }
      if (result.kind === 'adopt') {
        setMessage(
          `“${ballot}” takes the card — an empty dial means the past cancelled itself out.`,
        );
      } else if (result.kind === 'support') {
        setMessage(`Same party — the dial climbs to ${result.state.counter}.`);
      } else {
        setMessage(
          `Different party — one supporter cancelled, the dial drops to ${result.state.counter}.`,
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
      // Party glyphs are data on the chips, never keys: the three decisions live
      // on ↵, + and -, which no ballot can be.
      switch (key) {
        case 'Enter':
        case ' ':
          step({ kind: 'adopt' });
          break;
        case '+':
        case '=': // "+" shares a physical key with "=" — accept both, no shift needed.
          step({ kind: 'support' });
          break;
        case '-':
          step({ kind: 'against' });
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

  const value = useMemo<BallotGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      ballot: currentBallot(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <BallotGame.Provider value={value}>{children}</BallotGame.Provider>;
}
