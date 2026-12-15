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
  applyUnionWithParent,
  componentSize,
  createLevelDsu,
  edgeAnswer,
  judgeUnionPress,
  rootOf,
  unionBySizeParent,
  type DsuState,
  type UfLevel,
  type UfOp,
} from './engine/dsu';
import { countLabel } from '@/lib/utils/plural';

export const UNION_FIND_GAME_ID = 'union-find';

export type BridgeGameContextValue = DojoGameContextValue<
  UfLevel,
  {
    dsu: DsuState;
    bridges: [number, number][];
    opIndex: number;
    op: UfOp | null;
  }
>;

const BridgeGame = createDojoGameContext<BridgeGameContextValue>(
  'useBridgeGame',
  'BridgeGameProvider',
);

export const useBridgeGame = BridgeGame.useGame;
export const useBridgeBoard = BridgeGame.useBoard;

export function BridgeGameProvider({
  children,
  gameId = UNION_FIND_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<UfLevel> & { children: ReactNode }) {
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
    setShowIntro,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [dsu, setDsu] = useLevelScopedState<DsuState>(levelId, () => createLevelDsu(level));
  const [bridges, setBridges] = useLevelScopedState<[number, number][]>(levelId, () => [
    ...level.preBridges,
  ]);
  const [opIndex, setOpIndex] = useLevelScopedState(levelId, () => 0);

  const resetLevel = useCallback(() => {
    resetShell();
    setDsu(createLevelDsu(level));
    setBridges([...level.preBridges]);
    setOpIndex(0);
  }, [level, resetShell, setBridges, setDsu, setOpIndex]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const op = level.ops[opIndex] ?? null;

  /** Island key as shown on its keycap ('1'-based). */
  const k = useCallback((i: number) => level.islands[i]?.key ?? String(i + 1), [level]);

  const succeedAction = useCallback(
    (msg: string, nextDsu?: DsuState, newBridge?: [number, number]) => {
      const spent = actions + 1;
      setActions(spent);
      setError(false);
      if (nextDsu) setDsu(nextDsu);
      if (newBridge) setBridges((b) => [...b, newBridge]);
      const nextIdx = opIndex + 1;
      setOpIndex(nextIdx);
      if (nextIdx >= level.ops.length) {
        finishLevel(spent, msg);
      } else {
        setMessage(msg);
        playDojoTone(spent - 1);
      }
    },
    [
      actions,
      finishLevel,
      level.ops.length,
      opIndex,
      setActions,
      setBridges,
      setDsu,
      setError,
      setMessage,
      setOpIndex,
    ],
  );

  const answerConnected = useCallback(
    (yes: boolean) => {
      if (!op) return;
      const ra = rootOf(dsu, op.a);
      const rb = rootOf(dsu, op.b);
      const actual = ra === rb;
      if (yes !== actual) {
        failAction(
          actual
            ? `${k(op.a)} and ${k(op.b)} both climb to root ${k(ra)} — same tree. That's a yes.`
            : `${k(op.a)}'s root is ${k(ra)}, ${k(op.b)}'s root is ${k(rb)} — different trees. That's a no.`,
        );
        return;
      }
      succeedAction(
        actual
          ? `Yes — ${k(op.a)} and ${k(op.b)} both climb to root ${k(ra)}: one component.`
          : `No — ${k(op.a)}'s root is ${k(ra)}, ${k(op.b)}'s root is ${k(rb)}: different trees.`,
      );
    },
    [dsu, failAction, k, op, succeedAction],
  );

  const pressIsland = useCallback(
    (idx: number) => {
      if (!op || op.type !== 'union') return;
      const judged = judgeUnionPress(dsu, op.a, op.b, idx);
      if (!judged.ok) {
        if (judged.reason === 'outside') {
          failAction(
            `Island ${k(idx)} is in neither tree — union(${k(op.a)}, ${k(op.b)}) merges ${k(op.a)}'s and ${k(op.b)}'s components. Press one of their roots.`,
          );
        } else if (judged.reason === 'not-root') {
          failAction(
            `${k(idx)} isn't a root — the top of its tree is ${k(judged.root)}. Only a root can adopt.`,
          );
        } else {
          failAction(
            `Root ${k(idx)} leads ${countLabel(judged.pressedSize, 'island')}, root ${k(judged.otherRoot)} leads ${judged.otherSize} — small under big keeps trees shallow. Press ${k(judged.otherRoot)}.`,
          );
        }
        return;
      }
      const next = applyUnionWithParent(dsu, judged.winner, judged.loser);
      succeedAction(
        `Root ${k(judged.winner)} adopts ${k(judged.loser)}'s tree — one component of ${componentSize(next, judged.winner)}.`,
        next,
        [op.a, op.b],
      );
    },
    [dsu, failAction, k, op, succeedAction],
  );

  const answerEdge = useCallback(
    (pressed: 'c' | 'u') => {
      if (!op) return;
      const want = edgeAnswer(dsu, op.a, op.b);
      if (pressed !== want) {
        if (want === 'c') {
          failAction(
            `${k(op.a)} and ${k(op.b)} already share root ${k(rootOf(dsu, op.a))} — this bridge would only close a cycle. Press c to skip it.`,
          );
        } else {
          failAction(
            `${k(op.a)}'s root is ${k(rootOf(dsu, op.a))}, ${k(op.b)}'s root is ${k(rootOf(dsu, op.b))} — different trees, so this bridge is useful. Press u to build it.`,
          );
        }
        return;
      }
      if (want === 'c') {
        succeedAction(
          `Cycle — ${k(op.a)} and ${k(op.b)} already share root ${k(rootOf(dsu, op.a))}. Kruskal skips it.`,
        );
        return;
      }
      const winner = unionBySizeParent(dsu, op.a, op.b)!;
      const ra = rootOf(dsu, op.a);
      const loser = winner === ra ? rootOf(dsu, op.b) : ra;
      const next = applyUnionWithParent(dsu, winner, loser);
      succeedAction(
        `Built — union by size hangs root ${k(loser)} under root ${k(winner)}: ${componentSize(next, winner)} islands connected.`,
        next,
        [op.a, op.b],
      );
    },
    [dsu, failAction, k, op, succeedAction],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      if (key === 'r' || key === 'Escape') {
        resetLevel();
      } else if (key === '[' || key === ']') {
        stepLevel(key === '[' ? -1 : 1);
      } else if (op?.type === 'connected' && (key === 'y' || key === 'n')) {
        answerConnected(key === 'y');
      } else if (op?.type === 'union' && /^[1-9]$/.test(key)) {
        const idx = Number(key) - 1;
        if (idx < level.islands.length) pressIsland(idx);
        else handled = false;
      } else if (op?.type === 'edge' && (key === 'c' || key === 'u')) {
        answerEdge(key);
      } else {
        handled = false;
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [
      answerConnected,
      answerEdge,
      complete,
      handleCompleteKey,
      level.islands.length,
      op,
      pressIsland,
      resetLevel,
      setShowIntro,
      stepLevel,
    ],
  );

  const value = useMemo<BridgeGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      dsu,
      bridges,
      opIndex,
      op,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, dsu, bridges, opIndex, op, resetLevel, handleKey],
  );

  return <BridgeGame.Provider value={value}>{children}</BridgeGame.Provider>;
}
