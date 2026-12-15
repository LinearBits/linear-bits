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
  hashOf,
  isComplete,
  type BucketLevel,
  type BucketMove,
  type BucketOp,
  type BucketState,
} from './engine/buckets';

export const BUCKETS_GAME_ID = 'hash-map';

export type BucketGameContextValue = DojoGameContextValue<
  BucketLevel,
  {
    state: BucketState;
    op: BucketOp | null;
    /** True once the bucket is chosen and the chain walk is live. */
    walking: boolean;
  }
>;

const BucketGame = createDojoGameContext<BucketGameContextValue>(
  'useBucketGame',
  'BucketGameProvider',
);

export const useBucketGame = BucketGame.useGame;
export const useBucketBoard = BucketGame.useBoard;

export function BucketGameProvider({
  children,
  gameId = BUCKETS_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<BucketLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<BucketState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: BucketMove) => {
      const op = currentOp(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'wrongBucket' && op) {
          failAction(
            `h(${op.key}) = ${op.key} mod ${level.buckets} = ${result.expected} — a key never lands anywhere else.`,
          );
        } else if (result.reason === 'alreadyChosen') {
          failAction('The bucket is already chosen — walk the chain with l.');
        } else if (result.reason === 'noBucketYet' || result.reason === 'notLookup') {
          failAction(
            op
              ? `Hash first: press the bucket for h(${op.key}) = ${hashOf(level, op.key)}.`
              : 'Hash first.',
          );
        } else if (result.reason === 'endOfChain') {
          failAction('That is the end of the chain — declare the miss with x.');
        } else if (result.reason === 'passedKey') {
          failAction(
            op
              ? `${op.key} is right here — claim it with Enter.`
              : 'The key is right here — claim it with Enter.',
          );
        } else if (result.reason === 'notHere') {
          failAction(
            op
              ? `This cell does not hold ${op.key} — keep walking with l, or declare the miss with x at the end.`
              : 'Wrong cell.',
          );
        } else if (result.reason === 'stillSearching') {
          failAction('The chain still has cells — a miss is only proven at its end.');
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        finishLevel(spent, 'Every op resolved — one hash, one short walk each.');
        return;
      }
      if (result.kind === 'bucket' && op) {
        setMessage(
          op.kind === 'insert'
            ? `${op.key} chained into bucket ${hashOf(level, op.key)} — constant time, no search.`
            : `Bucket ${hashOf(level, op.key)} is the only place ${op.key} could be.`,
        );
      } else if (result.kind === 'walk') {
        setMessage('Not this cell — one more step down the chain.');
      } else if (result.kind === 'claim') {
        setMessage(`Found ${op?.key} — hit.`);
      } else {
        setMessage(`${op?.key} is not in the table, and only one chain had to be read.`);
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
      if (/^[0-8]$/.test(key)) {
        step({ kind: 'bucket', index: Number(key) });
      } else {
        switch (key) {
          case 'l':
          case 'ArrowRight':
            step({ kind: 'walk' });
            break;
          case 'Enter':
          case ' ':
            step({ kind: 'claim' });
            break;
          case 'x':
            step({ kind: 'declareAbsent' });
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
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<BucketGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      op: currentOp(level, state),
      walking: state.walkAt !== null,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <BucketGame.Provider value={value}>{children}</BucketGame.Provider>;
}
