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
  isEmptyRange,
  midOf,
  nodeCount,
  rangeAt,
  slotAt,
  type PlantLevel,
  type PlantMove,
  type PlantRange,
  type PlantSlot,
  type PlantState,
} from './engine/plant';

export const PLANT_GAME_ID = 'tree-build';

/** What each source is called in the copy. */
export const SOURCE_NAME = {
  array: 'sorted array',
  list: 'sorted list',
  stream: 'preorder stream',
} as const;

function rangeLabel(range: PlantRange): string {
  return isEmptyRange(range) ? `[${range.lo}, ${range.hi}] — empty` : `[${range.lo}, ${range.hi}]`;
}

export type TreeBuildGameContextValue = DojoGameContextValue<
  PlantLevel,
  {
    state: PlantState;
    /** The slot the cursor stands on. */
    slot: PlantSlot;
    /** The source range that slot owns (array and list modes; a full-span range on the stream). */
    range: PlantRange;
    /** The stream's next token, or undefined once it has run dry. Value tokens only on the sorted sources. */
    token: number | null | undefined;
    /** How many nodes this level plants in total. */
    total: number;
  }
>;

const TreeBuildGame = createDojoGameContext<TreeBuildGameContextValue>(
  'useTreeBuildGame',
  'TreeBuildGameProvider',
);

export const useTreeBuildGame = TreeBuildGame.useGame;
export const useTreeBuildBoard = TreeBuildGame.useBoard;

export function TreeBuildGameProvider({
  children,
  gameId = PLANT_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PlantLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<PlantState>(levelId, () => createState(level));
  const total = useMemo(() => nodeCount(level), [level]);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: PlantMove) => {
      const result = applyMove(level, state, move);
      // The slot and range the key was pressed ON — both messages need them,
      // and after a legal move the cursor has already moved somewhere else.
      const here = slotAt(state.root, state.path);
      const hereRange = rangeAt(level, state.path);
      if (!result.ok) {
        const range = result.range ?? hereRange;
        const pending = here.kind === 'node' && here.value === null;
        switch (result.reason) {
          case 'done':
            failAction('The tree is built — every hole is planted or sealed.');
            break;
          case 'notHole':
            failAction(
              'The cursor is on a planted node, not a hole — go down with h or l to reach its children.',
            );
            break;
          case 'emptyRange':
            failAction(
              `This hole owns ${rangeLabel(range)}: an empty range is the base case — seal it as null with n.`,
            );
            break;
          case 'rangeNotEmpty':
            failAction(
              level.mode === 'list'
                ? `This hole owns ${rangeLabel(range)}, ${countLabel(range.hi - range.lo + 1, 'value')} still to place — go left with h before anything is sealed.`
                : `This hole owns ${rangeLabel(range)}, ${countLabel(range.hi - range.lo + 1, 'value')} still to place — plant its middle with t, not a null.`,
            );
            break;
          case 'notMid':
            failAction(
              `Index ${result.value} is not the middle of ${rangeLabel(range)} — the root is m = ⌊(${range.lo} + ${range.hi}) / 2⌋ = ${result.wanted}. Move the picker with , and . first.`,
            );
            break;
          case 'leftFirst':
            failAction(
              `Inorder builds the left half of ${rangeLabel(range)} before it takes the head — press h to open this node and go left.`,
            );
            break;
          case 'leftOpen':
            failAction(
              'This node cannot take the head yet: its left subtree still has an open hole. Go left with h and finish it.',
            );
            break;
          case 'nullToken':
            failAction(
              'The next token is null — there is no node here. Seal the hole with n and the index moves on.',
            );
            break;
          case 'tokenNotNull':
            failAction(
              `The next token is ${result.value}, a real node — plant it with t; only a null token seals a hole.`,
            );
            break;
          case 'streamEmpty':
            failAction(
              'The stream has run dry — this serialization did not describe a whole tree.',
            );
            break;
          case 'rootFirst':
            failAction(
              level.mode === 'stream'
                ? 'Preorder takes the node before its children — plant this hole with t (or seal it with n) before going down.'
                : 'Plant the middle of this range with t first — the halves only exist once the root does.',
            );
            break;
          case 'leftDone':
            failAction(
              pending
                ? 'The left half is built — now this node takes the list head: press t.'
                : 'The left subtree is already settled — the right side is what remains: press l.',
            );
            break;
          case 'leftBeforeRight':
            failAction(
              'build(l, m-1) runs before build(m+1, r): the left subtree is still open, press h.',
            );
            break;
          case 'rootBeforeRight':
            failAction(
              'Inorder is left, root, right — the left half is done, so take the head with t before you go right.',
            );
            break;
          case 'noPicker':
            failAction(
              level.mode === 'list'
                ? 'The list has no index to pick — the head is the only value you can reach, and it comes out with t.'
                : 'The stream has nothing to pick — the shared index hands you the next token, and only t or n consume it.',
            );
            break;
          case 'pickerIdle':
            failAction(
              'The picker only matters while you are choosing a root for a non-empty hole.',
            );
            break;
          case 'pickerEdge':
            failAction(
              `The picker cannot leave the live range ${rangeLabel(range)} — everything outside it belongs to another subtree.`,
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

      if (isComplete(next)) {
        finishLevel(
          spent,
          level.mode === 'stream'
            ? `Stream consumed: ${countLabel(next.planted, 'node')} planted and ${countLabel(next.sealed, 'null')} sealed for ${countLabel(spent, 'action')} against par ${level.par}.`
            : `${countLabel(next.planted, 'node')} planted from the ${SOURCE_NAME[level.mode]} for ${countLabel(spent, 'action')} against par ${level.par} — a balanced BST, every empty range sealed.`,
        );
        return;
      }

      const climbed = result.climbed;
      const returned =
        climbed > 0
          ? ` Subtree settled — the recursion returned ${countLabel(climbed, 'level')}.`
          : '';
      if (result.kind === 'plant') {
        setMessage(
          level.mode === 'list'
            ? `Head ${result.planted} taken as this root — the list advances.${returned}`
            : level.mode === 'stream'
              ? `Planted ${result.planted} — the index moves on; its left subtree comes next.${returned}`
              : `Planted ${result.planted} as the root of ${rangeLabel(hereRange)} — its left half is ${rangeLabel({ lo: hereRange.lo, hi: midOf(hereRange) - 1 })}.${returned}`,
        );
      } else if (result.kind === 'seal') {
        setMessage(
          level.mode === 'stream'
            ? `Null token consumed — hole sealed.${returned}`
            : `Empty range sealed as null.${returned}`,
        );
      } else if (result.kind === 'left' || result.kind === 'right') {
        const range = rangeAt(level, next.path);
        setMessage(
          level.mode === 'stream'
            ? `Down the ${result.kind} side — the next token decides what this hole becomes.`
            : level.mode === 'list' && result.kind === 'left' && here.kind === 'hole'
              ? `Node opened, going left — its value waits until ${rangeLabel(range)} is built.`
              : `Down the ${result.kind} side — this hole owns ${rangeLabel(range)}.`,
        );
      } else {
        const range = rangeAt(level, next.path);
        setMessage(
          next.picker === midOf(range)
            ? `Picker on index ${next.picker} — the middle of ${rangeLabel(range)}.`
            : `Picker on index ${next.picker} of ${rangeLabel(range)}.`,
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
        case 't':
        case 'Enter':
        case ' ':
          step({ kind: 'plant' });
          break;
        case 'n':
          step({ kind: 'seal' });
          break;
        case 'h':
          step({ kind: 'left' });
          break;
        case 'l':
          step({ kind: 'right' });
          break;
        case ',':
        case 'ArrowLeft':
          step({ kind: 'pickPrev' });
          break;
        case '.':
        case 'ArrowRight':
          step({ kind: 'pickNext' });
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
  const view = useMemo(
    () => ({
      slot: slotAt(state.root, state.path),
      range: rangeAt(level, state.path),
      token: level.tokens[state.next],
    }),
    [level, state],
  );

  const value = useMemo<TreeBuildGameContextValue>(
    () => ({ ...shell, ...levelSet, gameId, state, ...view, total, resetLevel, handleKey }),
    [shell, levelSet, gameId, state, view, total, resetLevel, handleKey],
  );

  return <TreeBuildGame.Provider value={value}>{children}</TreeBuildGame.Provider>;
}
