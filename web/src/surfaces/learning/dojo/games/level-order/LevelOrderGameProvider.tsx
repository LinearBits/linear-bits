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
  expectedRows,
  isComplete,
  levelsOf,
  owedChildren,
  type TiersLevel,
  type TiersMove,
  type TiersState,
} from './engine/tiers';

export const TIERS_GAME_ID = 'level-order';

/** What the mode calls its per-level rule in the copy. */
export const MODE_NAME = {
  levels: 'level order',
  zigzag: 'zigzag order',
  sideview: 'the right side view',
} as const;

export type LevelOrderGameContextValue = DojoGameContextValue<
  TiersLevel,
  {
    state: TiersState;
    /** Node indices grouped by level, the answer the queue is reconstructing. */
    tiers: readonly (readonly number[])[];
    /** Children the just-popped node still owes, in push order. */
    owed: readonly number[];
  }
>;

const LevelOrderGame = createDojoGameContext<LevelOrderGameContextValue>(
  'useLevelOrderGame',
  'LevelOrderGameProvider',
);

export const useLevelOrderGame = LevelOrderGame.useGame;
export const useLevelOrderBoard = LevelOrderGame.useBoard;

export function LevelOrderGameProvider({
  children,
  gameId = TIERS_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<TiersLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<TiersState>(levelId, () => createState(level));
  const tiers = useMemo(() => levelsOf(level.nodes), [level.nodes]);
  const owed = useMemo(() => owedChildren(level, state), [level, state]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: TiersMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const pushKeys = level.arity === 'nary' ? 'c' : 'h then l';
        if (result.reason === 'done') {
          failAction('The queue is empty and every level is closed — ↵ takes the next level.');
        } else if (result.reason === 'childrenOwed') {
          failAction(
            `The node you just popped still owes ${countLabel(result.owed ?? 0, 'child')} — push them (${pushKeys}) before the next pop or close.`,
          );
        } else if (result.reason === 'snapshotSpent') {
          failAction(
            `All ${countLabel(result.sz ?? 0, 'node')} of this level's snapshot are popped — what is left in the queue is the NEXT level. Close this one with ;.`,
          );
        } else if (result.reason === 'notToggled') {
          failAction(
            'Zigzag toggles the direction flag between levels — press x before the first pop.',
          );
        } else if (result.reason === 'queueEmpty') {
          failAction('Nothing is waiting in the queue — close the level with ;.');
        } else if (result.reason === 'nothingPopped') {
          failAction(
            move.kind === 'record'
              ? 'Nothing has been popped on this level yet — pop with p, and append only the last pop.'
              : 'No popped node is waiting for its children — pop the head with p first.',
          );
        } else if (result.reason === 'notBinary') {
          failAction(
            'This is an n-ary tree: children have no left or right — push the next one with c.',
          );
        } else if (result.reason === 'notNary') {
          failAction('This is a binary tree — push the left child with h, then the right with l.');
        } else if (result.reason === 'noLeftChild') {
          failAction('This node has no left child — there is nothing to push on that side.');
        } else if (result.reason === 'noRightChild') {
          failAction('This node has no right child — there is nothing to push on that side.');
        } else if (result.reason === 'leftPushed') {
          failAction(
            `${result.value} is already in the queue — the right child (l) is the one still owed.`,
          );
        } else if (result.reason === 'leftFirst') {
          failAction(
            `Left before right, or the row comes out scrambled — push ${result.value} with h first.`,
          );
        } else if (result.reason === 'noChildLeft') {
          failAction(
            'Every child of that node is in the queue already — pop the next head with p.',
          );
        } else if (result.reason === 'notSideview') {
          failAction(
            `${MODE_NAME[level.mode]} keeps the whole row — there is no single value to append here.`,
          );
        } else if (result.reason === 'alreadyRecorded') {
          failAction('This level has its value already — close it with ;.');
        } else if (result.reason === 'notLast') {
          failAction(
            `That was pop ${(result.index ?? 0) + 1} of ${result.sz} — only i == sz-1, the last pop of the level, is appended.`,
          );
        } else if (result.reason === 'notZigzag') {
          failAction(
            `${MODE_NAME[level.mode]} never changes direction — there is no flag to toggle.`,
          );
        } else if (result.reason === 'levelOpen') {
          failAction(
            'The flag flips between levels, not in the middle of one — finish and close this level first.',
          );
        } else if (result.reason === 'alreadyToggled') {
          failAction('The direction for this level is already set — start popping with p.');
        } else if (result.reason === 'levelShort') {
          failAction(
            `The snapshot said sz = ${result.sz} and ${countLabel(result.index ?? 0, 'node')} of it ${result.index === 1 ? 'is' : 'are'} still in the queue — keep popping with p.`,
          );
        } else if (result.reason === 'notRecorded') {
          failAction('The last pop of this level is not appended yet — press r, then close.');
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
        const rows = expectedRows(level);
        // Side view's answer is one flat list; every other mode is a row per level.
        const answer =
          level.mode === 'sideview'
            ? `[${rows.flat().join(', ')}]`
            : rows.map((row) => `[${row.join(', ')}]`).join(' ');
        finishLevel(
          spent,
          `${countLabel(next.rows.length, 'level')} closed for ${countLabel(spent, 'action')} against par ${level.par} — ${answer}.`,
        );
        return;
      }

      if (result.kind === 'pop') {
        const pushHint =
          owedChildren(level, next).length === 0
            ? next.popped === next.sz
              ? level.mode === 'sideview' && !next.recorded
                ? 'a leaf, and the last of the level — append it with r'
                : 'a leaf, and the last of the level — close with ;'
              : 'a leaf — nothing to push, pop on'
            : `push its ${countLabel(owedChildren(level, next).length, 'child')} (${level.arity === 'nary' ? 'c' : 'h/l'})`;
        setMessage(
          `Popped ${result.value} as i = ${next.popped - 1} of sz = ${next.sz} — ${pushHint}.`,
        );
      } else if (result.kind === 'push' || result.kind === 'pushChild') {
        setMessage(
          next.current === null
            ? `Pushed ${result.value} — that node is done; the queue holds ${countLabel(next.queue.length, 'node')}.`
            : `Pushed ${result.value} — ${countLabel(owedChildren(level, next).length, 'child')} still owed.`,
        );
      } else if (result.kind === 'record') {
        setMessage(
          `Appended ${result.value}: i == sz-1, the rightmost of this level. Close with ;.`,
        );
      } else if (result.kind === 'toggle') {
        setMessage(
          `Flag toggled — this level fills ${next.leftToRight ? 'left to right' : 'right to left, from slot sz-1 down'}.`,
        );
      } else {
        const closed = result.closed ?? [];
        setMessage(
          `Level ${next.level - 1} closed as [${closed.join(', ')}] — new snapshot sz = ${next.sz}.${level.mode === 'zigzag' ? ' Toggle the flag with x.' : ''}`,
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
        case 'p':
          step({ kind: 'pop' });
          break;
        case 'h':
        case 'ArrowLeft':
          step({ kind: 'push', slot: 'left' });
          break;
        case 'l':
        case 'ArrowRight':
          step({ kind: 'push', slot: 'right' });
          break;
        case 'c':
          step({ kind: 'pushChild' });
          break;
        case 'r':
          step({ kind: 'record' });
          break;
        case 'x':
          step({ kind: 'toggle' });
          break;
        case ';':
        case 'Enter':
        case ' ':
          step({ kind: 'close' });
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

  const value = useMemo<LevelOrderGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      tiers,
      owed,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, tiers, owed, resetLevel, handleKey],
  );

  return <LevelOrderGame.Provider value={value}>{children}</LevelOrderGame.Provider>;
}
