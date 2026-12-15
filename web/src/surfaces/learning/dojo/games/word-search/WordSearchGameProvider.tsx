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
  DIRECTIONS,
  LEVELS,
  acceptedLetters,
  applyMove,
  createState,
  currentNode,
  isComplete,
  nextDirection,
  nextStart,
  openDirections,
  trailWord,
  type TrailDirection,
  type TrailLevel,
  type TrailMove,
  type TrailState,
} from './engine/trail';

export const TRAIL_GAME_ID = 'word-search';

/** How a refused direction is named in the copy, with the key that walks it. */
function dirLabel(direction: TrailDirection): string {
  const { name, key } = DIRECTIONS[direction];
  return `${name} (${key})`;
}

export type TrailGameContextValue = DojoGameContextValue<
  TrailLevel,
  {
    state: TrailState;
    /** The letters the trail spells right now. */
    spelled: string;
    /** The letters the trie accepts from the head of the trail. */
    accepts: string;
    /** The direction the walk owes next from the head, or null when the head is dry. */
    owed: TrailDirection | null;
    /** The cell the scan will hand over on the next s, or -1. */
    upcomingStart: number;
    /** The word the head of the trail ends, waiting to be claimed. */
    claimable: string | null;
  }
>;

const TrailGame = createDojoGameContext<TrailGameContextValue>(
  'useTrailGame',
  'WordSearchGameProvider',
);

export const useTrailGame = TrailGame.useGame;
export const useTrailBoard = TrailGame.useBoard;

export function WordSearchGameProvider({
  children,
  gameId = TRAIL_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<TrailLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<TrailState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: TrailMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const owedHint =
          result.expected !== undefined
            ? ` The walk owes ${dirLabel(result.expected)} next.`
            : ' No direction still fits from here — restore with u.';
        if (result.reason === 'noTrail') {
          failAction('No walk is running — hand the next viable cell to the walk with s.');
        } else if (result.reason === 'trailLive') {
          failAction(
            `The trail still stands on ${countLabel(state.trail.length, 'marked cell')} — the scan only moves on once every mark is restored with u.`,
          );
        } else if (result.reason === 'claimFirst') {
          failAction(
            `The trail spells ${result.wanted}, a whole word — the base case comes first: claim it with e.`,
          );
        } else if (result.reason === 'offGrid') {
          failAction(`There is no cell that way — off the board is pruned on sight.${owedHint}`);
        } else if (result.reason === 'onTrail') {
          failAction(
            `That cell is already marked on this trail — a cell is never reused.${owedHint}`,
          );
        } else if (result.reason === 'wrongLetter') {
          failAction(
            result.wanted
              ? `That cell reads ${result.letter}, and the ${level.mode === 'trie' ? 'trie only accepts' : 'word needs'} ${[...result.wanted].join(' or ')} here — pruned.${owedHint}`
              : `That cell reads ${result.letter}, and nothing can follow ${trailWord(level, state)} — pruned.${owedHint}`,
          );
        } else if (result.reason === 'alreadyTried') {
          failAction(`That direction was already walked from this cell and restored.${owedHint}`);
        } else if (result.reason === 'notInOrder') {
          failAction(
            `That neighbour fits, but the walk tries north, east, south, west in order — ${dirLabel(result.expected!)} comes first.`,
          );
        } else if (result.reason === 'branchOpen') {
          failAction(
            `Not dry yet — step ${dirLabel(result.expected!)} first; the walk only restores once no direction still fits.`,
          );
        } else if (result.reason === 'nothingToClaim') {
          failAction(
            `${trailWord(level, state)} is not a whole word yet — keep stepping${level.mode === 'trie' ? ' along the trie' : ''}.`,
          );
        }
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);

      if (isComplete(next)) {
        finishLevel(
          spent,
          next.outcome === 'found'
            ? `${level.words[0]} traced through ${countLabel(next.trail.length, 'cell')} for ${countLabel(spent, 'action')} against par ${level.par}.`
            : next.found.length > 0
              ? `Scan exhausted — ${next.found.join(', ')} claimed in ${countLabel(spent, 'action')} against par ${level.par}.`
              : `Scan exhausted — ${level.words.join(', ')} ${level.words.length === 1 ? 'is' : 'are'} provably not on this board, for ${countLabel(spent, 'action')}.`,
        );
        return;
      }

      if (result.kind === 'start') {
        setMessage(
          `Start on cell ${next.scanAt + 1}: ${trailWord(level, next)} marked — the walk looks north first.`,
        );
      } else if (result.kind === 'step') {
        const node = currentNode(next);
        setMessage(
          node.word !== null
            ? `${trailWord(level, next)} — that is a whole word. Claim it with e.`
            : `${trailWord(level, next)} marked, ${countLabel(next.trail.length, 'cell')} deep — next the ${level.mode === 'trie' ? 'trie accepts' : 'word needs'} ${[...acceptedLetters(next)].join(' or ')}.`,
        );
      } else if (result.kind === 'restore') {
        setMessage(
          next.trail.length === 0
            ? 'Back to the start cell and restored — this start is spent. Move the scan on with s.'
            : openDirections(level, next).length === 0
              ? `Restored — back on ${trailWord(level, next)}, and nothing fits from here either: restore again with u.`
              : `Restored — back on ${trailWord(level, next)}, ${countLabel(openDirections(level, next).length, 'direction')} left that still fits.`,
        );
      } else {
        setMessage(
          `${result.word} claimed and cut from the trie — the walk keeps going from the same cell.`,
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
        case 'k':
        case 'ArrowUp':
          step({ kind: 'step', direction: 0 });
          break;
        case 'l':
        case 'ArrowRight':
          step({ kind: 'step', direction: 1 });
          break;
        case 'j':
        case 'ArrowDown':
          step({ kind: 'step', direction: 2 });
          break;
        case 'h':
        case 'ArrowLeft':
          step({ kind: 'step', direction: 3 });
          break;
        case 'u':
        case 'Backspace':
          step({ kind: 'restore' });
          break;
        case 's':
          step({ kind: 'start' });
          break;
        case 'e':
        case 'Enter':
          step({ kind: 'claim' });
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

  const value = useMemo<TrailGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      spelled: trailWord(level, state),
      accepts: acceptedLetters(state),
      owed: state.trail.length > 0 ? nextDirection(level, state) : null,
      upcomingStart: state.trail.length === 0 && !state.done ? nextStart(level, state) : -1,
      claimable: state.trail.length > 0 ? currentNode(state).word : null,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <TrailGame.Provider value={value}>{children}</TrailGame.Provider>;
}
