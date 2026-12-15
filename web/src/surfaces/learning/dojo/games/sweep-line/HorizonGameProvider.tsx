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
import { countLabel } from '@/lib/utils/plural';
import {
  LEVELS,
  applyMove,
  buildEvents,
  createState,
  isComplete,
  openSpans,
  peakMissed,
  peakOf,
  refusalMessage,
  type HorizonEvent,
  type HorizonLevel,
  type HorizonMove,
  type HorizonState,
} from './engine/horizon';

export const HORIZON_GAME_ID = 'sweep-line';

export type HorizonGameContextValue = DojoGameContextValue<
  HorizonLevel,
  {
    state: HorizonState;
    /** The sorted +1/-1 queue the sweep reads; the sort is setup, not the drill. */
    events: readonly HorizonEvent[];
    /** Spans the beam currently covers, so the board can light their bars. */
    covered: readonly number[];
    /** True once the queue ran dry with the real maximum never recorded. */
    missed: boolean;
  }
>;

const HorizonGame = createDojoGameContext<HorizonGameContextValue>(
  'useHorizonGame',
  'HorizonGameProvider',
);

export const useHorizonGame = HorizonGame.useGame;
export const useHorizonBoard = HorizonGame.useBoard;

/** True for every level the game can generate, in either mode. */
function settledLine(level: HorizonLevel, events: readonly HorizonEvent[]): string {
  const peak = peakOf(level);
  if (level.mode === 'first-peak') {
    return `Peak overlap ${countLabel(peak.overlap, 'span')}, first reached at ${peak.pos} — one pass gave you both the height and the place.`;
  }
  return `Peak overlap ${countLabel(peak.overlap, 'span')} — read straight off the running count in ${countLabel(events.length, 'stop')}, every one of them a boundary.`;
}

export function HorizonGameProvider({
  children,
  gameId = HORIZON_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<HorizonLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<HorizonState>(levelId, () => createState(level));
  const events = useMemo(() => buildEvents(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: HorizonMove) => {
      const upcoming = events[state.at] ?? null;
      const result = applyMove(level, state, move);
      if (!result.ok) {
        // Every refusal is explained by the engine, beside the rule that raised it.
        failAction(refusalMessage(level, state, result.reason));
        return;
      }

      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);

      if (isComplete(result.state)) {
        finishLevel(spent, settledLine(level, events));
        return;
      }
      if (peakMissed(result.state)) {
        // The move was legal; the run is simply dead, so it costs nothing extra.
        setError(true);
        setMessage(
          `The queue is empty with ${state.best} recorded, but the beam reached ${peakOf(level).overlap} — press r and record the count the moment it passes your best.`,
        );
        return;
      }
      if (result.state.phase === 'locate' && state.phase === 'sweep') {
        setMessage(
          `Peak of ${result.state.best} recorded. Now walk the marker with ← and → to the boundary where the count first hit it, then press ↵.`,
        );
        return;
      }
      if (result.kind === 'open') {
        setMessage(
          `Start at ${upcoming?.pos} — the beam covers ${countLabel(result.state.count, 'span')}.`,
        );
      } else if (result.kind === 'close') {
        setMessage(
          `End at ${upcoming?.pos} — the beam is down to ${countLabel(result.state.count, 'span')}.`,
        );
      } else if (result.kind === 'record') {
        setMessage(`Best is now ${result.state.best} — nothing else can raise it until a start.`);
      } else {
        setMessage(`Marker on the boundary at ${events[result.state.marker]?.pos}.`);
      }
    },
    [
      actions,
      events,
      failAction,
      finishLevel,
      level,
      setActions,
      setError,
      setMessage,
      setState,
      state,
    ],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      // The board is made of numbers, so letters are free for controls — and
      // +, − and ! are shifted on most layouts, hence the o/c/p aliases.
      switch (key) {
        case '+':
        case 'o':
        case 'O':
          step({ kind: 'open' });
          break;
        case '-':
        case 'c':
        case 'C':
          step({ kind: 'close' });
          break;
        case '!':
        case 'p':
        case 'P':
          step({ kind: 'record' });
          break;
        case 'ArrowLeft':
          step({ kind: 'marker', dir: -1 });
          break;
        case 'ArrowRight':
          step({ kind: 'marker', dir: 1 });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'settle' });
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
  const covered = useMemo(() => openSpans(level, state), [level, state]);

  const value = useMemo<HorizonGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      events,
      covered,
      missed: peakMissed(state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, events, covered, resetLevel, handleKey],
  );

  return <HorizonGame.Provider value={value}>{children}</HorizonGame.Provider>;
}
