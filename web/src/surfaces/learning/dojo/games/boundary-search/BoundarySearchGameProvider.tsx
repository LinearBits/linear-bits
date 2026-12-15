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
  LAW_INFO,
  LEVELS,
  applyMove,
  createState,
  faceOf,
  isComplete,
  isFirstTrue,
  keyFace,
  lampAt,
  payloadOf,
  rangeEmpty,
  type VergeLevel,
  type VergeMove,
  type VergeState,
} from './engine/verge';

export const VERGE_GAME_ID = 'boundary-search';

export type BoundarySearchGameContextValue = DojoGameContextValue<
  VergeLevel,
  {
    state: VergeState;
    /** The answer is the first lit card (true) or the last one (false). */
    firstTrue: boolean;
    /** The lamp under the card flipped for this range, or null before a flip. */
    lamp: boolean | null;
    /** The live range is empty: only a verdict is left. */
    empty: boolean;
  }
>;

const BoundarySearchGame = createDojoGameContext<BoundarySearchGameContextValue>(
  'useBoundarySearchGame',
  'BoundarySearchGameProvider',
);

export const useBoundarySearchGame = BoundarySearchGame.useGame;
export const useBoundarySearchBoard = BoundarySearchGame.useBoard;

export function BoundarySearchGameProvider({
  children,
  gameId = VERGE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<VergeLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<VergeState>(levelId, () => createState(level));
  const firstTrue = isFirstTrue(level.law);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: VergeMove) => {
      const result = applyMove(level, state, move);
      const info = LAW_INFO[level.law];
      const litSide = firstTrue ? 'right' : 'left';
      const litKey = firstTrue ? 'h' : 'l';
      const darkKey = firstTrue ? 'l' : 'h';
      if (!result.ok) {
        const face = result.index !== undefined ? faceOf(level, result.index) : '';
        if (result.reason === 'rangeEmpty') {
          failAction(
            state.candidate === null
              ? 'The range is empty and the slot is bare — declare "no boundary" with x.'
              : `The range is empty — emit the slot's card ${faceOf(level, state.candidate)} with e.`,
          );
        } else if (result.reason === 'alreadyFlipped') {
          failAction(
            `${face} is already face up — read its lamp, then file it (r) or cut a half (h / l).`,
          );
        } else if (result.reason === 'noFlip') {
          failAction('Flip the middle card with m first — a bisect reads a lamp before it cuts.');
        } else if (result.reason === 'lampFalse') {
          failAction(
            `${face} is dark (${info.rule} fails), so it can never be the boundary — nothing to file. Drop its side with ${darkKey}.`,
          );
        } else if (result.reason === 'alreadyFiled') {
          failAction(
            `${face} is already in the slot — drop the ${litSide} half with ${litKey} and keep hunting.`,
          );
        } else if (result.reason === 'unfiled') {
          failAction(
            `${face} is lit — it may be the boundary. File it with r before you cut, or the answer walks off the board.`,
          );
        } else if (result.reason === 'wrongHalf') {
          failAction(
            result.lamp
              ? `${face} is lit, so every card to its ${litSide} is lit too and cannot be the ${info.end} lit card. Drop that half with ${litKey}.`
              : `${face} is dark, so every card to its ${firstTrue ? 'left' : 'right'} is dark too. Drop that half with ${darkKey}.`,
          );
        } else if (result.reason === 'rangeOpen') {
          failAction(
            `${countLabel(state.hi - state.lo + 1, 'card')} still unruled — keep flipping with m until the range is empty.`,
          );
        } else if (result.reason === 'slotEmpty') {
          failAction(
            'The slot is bare: no flipped card ever lit, so there is no boundary — press x.',
          );
        } else if (result.reason === 'slotFilled') {
          failAction(`The slot holds ${face} — that IS the boundary. Emit it with e.`);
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
          next.verdict === 'emit'
            ? `Boundary at index ${next.candidate}: ${info.payloadName} is ${payloadOf(level, next.candidate!)} — ${countLabel(next.revealed.length, 'flip')} settled ${countLabel(level.cards.length, 'card')}.`
            : `No card lit — ${info.noneMeaning ?? 'no boundary'}, proven by an empty range in ${countLabel(next.revealed.length, 'flip')}.`,
        );
        return;
      }

      if (result.kind === 'flip') {
        const index = next.flipped!;
        setMessage(
          result.lamp
            ? `${faceOf(level, index)} lights (${info.rule}) — file it with r, then drop the ${litSide} half with ${litKey}.`
            : `${faceOf(level, index)} is dark (${info.rule} fails) — drop its half with ${darkKey}.`,
        );
      } else if (result.kind === 'file') {
        setMessage(
          `${faceOf(level, next.candidate!)} is in the slot — ${firstTrue ? 'an earlier lit card may still sit to its left' : 'a later lit card may still sit to its right'}, so keep cutting.`,
        );
      } else if (rangeEmpty(next)) {
        setMessage(
          next.candidate === null
            ? 'Range empty and no card ever lit — declare it with x.'
            : `Range empty — the slot's ${faceOf(level, next.candidate)} is provably the ${info.end} lit card. Emit it with e.`,
        );
      } else {
        setMessage(
          `Kept cards ${next.lo}..${next.hi} — ${countLabel(next.hi - next.lo + 1, 'card')} left. Flip the middle with m.`,
        );
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      firstTrue,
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
      switch (key) {
        case 'm':
          step({ kind: 'flip' });
          break;
        case 'r':
          step({ kind: 'file' });
          break;
        case 'h':
        case 'ArrowLeft':
          step({ kind: 'cutRight' });
          break;
        case 'l':
        case 'ArrowRight':
          step({ kind: 'cutLeft' });
          break;
        case 'e':
        case 'Enter':
          step({ kind: 'emit' });
          break;
        case 'x':
          step({ kind: 'none' });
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

  const value = useMemo<BoundarySearchGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      firstTrue,
      lamp: state.flipped === null ? null : lampAt(level, state.flipped),
      empty: rangeEmpty(state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, firstTrue, resetLevel, handleKey],
  );

  return <BoundarySearchGame.Provider value={value}>{children}</BoundarySearchGame.Provider>;
}

/** The key as the board names it, e.g. "target k" or "ticket 7". */
export function keyLabel(level: VergeLevel): string {
  return `${LAW_INFO[level.law].keyName} ${keyFace(level)}`;
}
