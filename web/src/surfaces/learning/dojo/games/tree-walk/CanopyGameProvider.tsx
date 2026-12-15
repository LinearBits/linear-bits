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
  nextTarget,
  subtree,
  type CanopyLevel,
  type CanopyMove,
  type CanopyState,
} from './engine/canopy';

export const CANOPY_GAME_ID = 'tree-walk';

export const ORDER_LABEL: Record<CanopyLevel['order'], string> = {
  inorder: 'inorder — left, node, right',
  preorder: 'preorder — node, left, right',
  postorder: 'postorder — left, right, node',
};

/** Why the tree refused this visit, in terms of the order being drilled. */
function explainOutOfOrder(level: CanopyLevel, state: CanopyState, expected: number): string {
  const here = level.nodes[state.cursor]!.value;
  const want = level.nodes[expected]!.value;
  const inLeftSubtree = (() => {
    const left = level.nodes[state.cursor]!.left;
    return left !== null && subtree(level.nodes, left).includes(expected);
  })();
  if (level.order === 'inorder') {
    return inLeftSubtree
      ? `${here} still has unvisited nodes on its left — inorder finishes the whole left subtree first, starting with ${want}.`
      : `Inorder wants ${want} next, not ${here}: a node waits until everything left of it is visited.`;
  }
  if (level.order === 'preorder') {
    return `Preorder wants ${want} next, not ${here} — visit each node the moment you arrive, then go left before right.`;
  }
  return `Postorder wants ${want} next, not ${here} — a parent waits until BOTH of its subtrees are done.`;
}

export type CanopyGameContextValue = DojoGameContextValue<
  CanopyLevel,
  {
    state: CanopyState;
    /** Node the traversal demands next, or null when the walk is done. */
    target: number | null;
  }
>;

const CanopyGame = createDojoGameContext<CanopyGameContextValue>(
  'useCanopyGame',
  'CanopyGameProvider',
);

export const useCanopyGame = CanopyGame.useGame;
export const useCanopyBoard = CanopyGame.useBoard;

export function CanopyGameProvider({
  children,
  gameId = CANOPY_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<CanopyLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<CanopyState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: CanopyMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'noChild') {
          failAction(
            `${level.nodes[state.cursor]!.value} has no ${move === 'left' ? 'left' : 'right'} child — that branch ends here.`,
          );
        } else if (result.reason === 'atRoot') {
          failAction(`${level.nodes[state.cursor]!.value} is the root — nothing sits above it.`);
        } else if (result.reason === 'alreadyVisited') {
          failAction(
            `${level.nodes[state.cursor]!.value} is already visited — every node is taken once.`,
          );
        } else if (result.reason === 'outOfOrder' && result.expected !== undefined) {
          failAction(explainOutOfOrder(level, state, result.expected));
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (result.kind === 'move') {
        setMessage(`At ${level.nodes[result.state.cursor]!.value}.`);
        return;
      }
      const visited = result.state.visited.length;
      if (isComplete(level, result.state)) {
        finishLevel(
          spent,
          `Walk complete — ${result.state.visited.map((index) => level.nodes[index]!.value).join(' → ')}.`,
        );
        return;
      }
      setMessage(
        `Visited ${level.nodes[state.cursor]!.value} — ${visited} of ${level.nodes.length}.`,
      );
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      // While the intro is up, Enter activates its Start button — never a visit.
      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      switch (key) {
        case 'h':
        case 'ArrowLeft':
          step('left');
          break;
        case 'l':
        case 'ArrowRight':
          step('right');
          break;
        case 'u':
        case 'k':
        case 'ArrowUp':
          step('up');
          break;
        case 'Enter':
        case ' ':
          step('visit');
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

  const target = nextTarget(level, state);

  const value = useMemo<CanopyGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      target,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, target, resetLevel, handleKey],
  );

  return <CanopyGame.Provider value={value}>{children}</CanopyGame.Provider>;
}
