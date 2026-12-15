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
  isComplete,
  pairArea,
  shorterSide,
  sideIndex,
  sideMax,
  type WallsLevel,
  type WallsMove,
  type WallsSide,
  type WallsState,
} from './engine/walls';

export const WALLS_GAME_ID = 'shorter-wall';

/** What the player is being asked for right now — the touch pad keys off it. */
export type WallsPhase = 'pair' | 'stamp' | 'choose' | 'verdict' | 'done';

const MAX_NAME: Record<WallsSide, string> = { left: 'maxL', right: 'maxR' };
const MOVE_KEY: Record<WallsSide, string> = { left: 'l', right: 'h' };

export type WallsGameContextValue = DojoGameContextValue<
  WallsLevel,
  {
    state: WallsState;
    phase: WallsPhase;
    /** Area: what the pair the pointers stand on holds right now. */
    area: number;
    /** Which wall the law lets move next. */
    shorter: WallsSide | 'tie';
  }
>;

const WallsGame = createDojoGameContext<WallsGameContextValue>(
  'useWallsGame',
  'ShorterWallGameProvider',
);

export const useWallsGame = WallsGame.useGame;
export const useWallsBoard = WallsGame.useBoard;

export function phaseOf(level: WallsLevel, state: WallsState): WallsPhase {
  if (state.done) return 'done';
  if (level.mode === 'area') {
    // A pair that beats the best owes a stamp: applyMove refuses l and h until
    // it is taken, so the prompt has to ask for s and nothing else.
    return pairArea(level, state) > state.best ? 'stamp' : 'pair';
  }
  return state.open === null ? 'choose' : 'verdict';
}

export function ShorterWallGameProvider({
  children,
  gameId = WALLS_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<WallsLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<WallsState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: WallsMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const side = result.side ?? 'left';
        const other: WallsSide = side === 'left' ? 'right' : 'left';
        switch (result.reason) {
          case 'done':
            failAction('The pointers have met — this shore is settled. ↵ takes the next level.');
            break;
          case 'tallerWall':
            failAction(
              `The ${side} wall is ${result.value}, taller than the ${result.other} on the ${other} — the shorter wall is the one that moves. Press ${MOVE_KEY[other]}.`,
            );
            break;
          case 'missedBest':
            failAction(
              `This pair holds ${result.value}, more than the best ${result.other} — stamp it with s before you move a wall.`,
            );
            break;
          case 'notBetter':
            failAction(
              `This pair holds ${result.value}, no better than the best ${result.other} — no stamp; move the shorter wall with l or h.`,
            );
            break;
          case 'alreadyStamped':
            failAction(
              `This pair already is the best (${result.value}) — move the shorter wall on with l or h.`,
            );
            break;
          case 'wallOpen':
            failAction(
              `The ${side} wall is open and owes its verdict — f fills it to ${MAX_NAME[side]}, u makes it the new ${MAX_NAME[side]}.`,
            );
            break;
          case 'noWallOpen':
            failAction(
              'No wall is open yet — name the shorter wall first (l for the left, h for the right), then judge it.',
            );
            break;
          case 'notBelowMax':
            failAction(
              `The ${side} wall is ${result.value}, at or above ${MAX_NAME[side]} ${result.other} — nothing pools on it; it becomes the max. Press u.`,
            );
            break;
          case 'notAboveMax':
            failAction(
              `The ${side} wall is ${result.value}, under ${MAX_NAME[side]} ${result.other} — it fills by ${result.other! - result.value!}, it does not raise the max. Press f.`,
            );
            break;
          case 'wrongMode':
            failAction(
              level.mode === 'area'
                ? 'This is a container level — s stamps a pair that beats the best; f and u belong to rain levels.'
                : 'This is a rain level — nothing to stamp. Name the shorter wall with l or h, then f fills it or u raises the max.',
            );
            break;
        }
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);

      const n = level.heights.length;
      if (isComplete(next)) {
        finishLevel(
          spent,
          level.mode === 'area'
            ? `Best container ${next.best} found for ${countLabel(spent, 'action')} against par ${level.par} — ${countLabel(n, 'wall')}, ${countLabel(n - 1, 'move')}, and the ${(n * (n - 1)) / 2} pairs were never listed.`
            : `${countLabel(next.water, 'unit')} of water trapped for ${countLabel(spent, 'action')} against par ${level.par} — ${countLabel(n - 1, 'wall')} retired in one pass, no prefix or suffix table.`,
        );
        return;
      }

      if (result.kind === 'stamp') {
        const width = next.r - next.l;
        const low = Math.min(level.heights[next.l]!, level.heights[next.r]!);
        setMessage(`Stamped ${next.best} — width ${width} × height ${low} is the new best.`);
      } else if (result.kind === 'left' || result.kind === 'right') {
        const side: WallsSide = result.kind;
        if (level.mode === 'area') {
          const retiredHeight = level.heights[sideIndex(state, side)]!;
          setMessage(
            `Retired the ${side} wall (${retiredHeight}) — the pair now holds ${pairArea(level, next)} against the best ${next.best}.`,
          );
        } else {
          const height = level.heights[sideIndex(next, side)]!;
          const max = sideMax(next, side);
          setMessage(
            `${side === 'left' ? 'Left' : 'Right'} wall ${height} is the shorter — against ${MAX_NAME[side]} ${max}: under it, f fills; at or above, u raises.`,
          );
        }
      } else if (result.kind === 'fill') {
        setMessage(
          `Filled ${countLabel(result.added ?? 0, 'unit')} over that wall — ${countLabel(next.water, 'unit')} trapped so far.`,
        );
      } else {
        const side = state.open ?? 'left';
        setMessage(
          `${MAX_NAME[side]} is now ${sideMax(next, side)} — a wall at its side max holds no water.`,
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
        case 'l':
        case 'ArrowRight':
          step({ kind: 'left' });
          break;
        case 'h':
        case 'ArrowLeft':
          step({ kind: 'right' });
          break;
        case 's':
          step({ kind: 'stamp' });
          break;
        case 'Enter':
        case ' ':
          // The shell's confirm key: it stamps where stamping exists, and is
          // swallowed on rain levels rather than charged as a refused action.
          if (level.mode === 'area') step({ kind: 'stamp' });
          break;
        case 'f':
          step({ kind: 'fill' });
          break;
        case 'u':
          step({ kind: 'raise' });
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
    [complete, handleCompleteKey, level, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<WallsGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      phase: phaseOf(level, state),
      area: state.done ? 0 : pairArea(level, state),
      shorter: state.done ? 'tie' : shorterSide(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <WallsGame.Provider value={value}>{children}</WallsGame.Provider>;
}
