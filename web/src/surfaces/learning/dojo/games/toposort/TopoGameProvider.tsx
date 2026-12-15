import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { playDojoMelody, playDojoTone } from '@/store/dojo/dojoAudio';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import {
  LEVELS,
  inDegrees,
  layerOf,
  readyIndices,
  unmetPrereq,
  type TopoLevel,
} from './engine/graph';

export const TOPO_GAME_ID = 'toposort';

/**
 * The reset is omitted from the shared shape and restated because it takes a
 * flag that keeps the hint open. `shake` is this game's own: the *node index*
 * that was refused, which the board also uses to light that node's edges.
 */
export type TopoGameContextValue = Omit<DojoGameContextValue<TopoLevel>, 'resetLevel'> & {
  levelIndex: number;
  locked: number[];
  lockedSet: ReadonlySet<number>;
  ready: number[];
  readySet: ReadonlySet<number>;
  indegs: number[];
  layers: number[];
  mistakes: number;
  shake: { idx: number; seq: number } | null;
  calledCycle: boolean;
  stuck: boolean;
  showHint: boolean;
  resetLevel: (keepHint?: boolean) => void;
  toggleHint: () => void;
};

const TopoGame = createDojoGameContext<TopoGameContextValue>('useTopoGame', 'TopoGameProvider');

export const useTopoGame = TopoGame.useGame;
export const useTopoBoard = TopoGame.useBoard;

/**
 * Toposort on the same shell as every other dojo game. What stays local is only
 * what the shell has no opinion about: the graph state (`locked`, `calledCycle`),
 * the hint toggle, and a shake carrying the *node index* that was refused — kept
 * in state rather than on the shell's DOM shake, because the refused node's
 * incoming edges light up with it.
 */
export function TopoGameProvider({
  children,
  gameId = TOPO_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<TopoLevel> & { children: ReactNode }) {
  const levelSet = useDojoLevelSet(levelList);
  const { levelIds } = levelSet;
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

  const [locked, setLocked] = useState<number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [shake, setShake] = useState<{ idx: number; seq: number } | null>(null);
  const [calledCycle, setCalledCycle] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const shakeSeqRef = useRef(0);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lockedSet = useMemo(() => new Set(locked), [locked]);
  const indegs = useMemo(() => inDegrees(level.nodes, level.edges, lockedSet), [level, lockedSet]);
  const ready = useMemo(
    () => readyIndices(level.nodes, level.edges, lockedSet),
    [level, lockedSet],
  );
  const readySet = useMemo(() => new Set(ready), [ready]);
  const layers = useMemo(() => layerOf(level.nodes, level.edges), [level]);

  const stuck = !complete && ready.length === 0 && locked.length < level.nodes.length;
  const levelIndex = levelIds.indexOf(level.id);

  const resetLevel = useCallback(
    (keepHint = false) => {
      resetShell();
      setActions(0);
      setLocked([]);
      setMistakes(0);
      setShake(null);
      setCalledCycle(false);
      if (!keepHint) setShowHint(false);
    },
    [resetShell, setActions],
  );

  const toggleHint = useCallback(() => setShowHint((h) => !h), []);

  // Reset during render so no frame ever pairs the new level's graph with the
  // previous level's locked indices, which index into a different node list.
  const [renderedLevelId, setRenderedLevelId] = useState(levelId);
  if (renderedLevelId !== levelId) {
    setRenderedLevelId(levelId);
    resetLevel();
    setShowIntro(true);
  }

  useEffect(
    () => () => {
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
    },
    [],
  );

  const refuse = useCallback(
    (msg: string, idx: number | null) => {
      setMistakes((m) => m + 1);
      failAction(msg);
      if (idx == null) return;
      shakeSeqRef.current += 1;
      const seq = shakeSeqRef.current;
      setShake({ idx, seq });
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      shakeTimer.current = setTimeout(() => {
        setShake((s) => (s && s.seq === seq ? null : s));
      }, 450);
    },
    [failAction],
  );

  const lock = useCallback(
    (idx: number) => {
      const next = [...locked, idx];
      const spent = actions + 1;
      setLocked(next);
      setActions(spent);
      setMessage(undefined);
      setError(false);
      if (next.length === level.nodes.length) {
        finishLevel(spent, undefined, () => playDojoMelody(next));
      } else {
        playDojoTone(idx);
      }
    },
    [actions, finishLevel, level, locked, setActions, setError, setMessage],
  );

  const callCycle = useCallback(() => {
    if (!stuck) {
      refuse('Something is still ready — keep going', null);
      return;
    }
    const spent = actions + 1;
    setCalledCycle(true);
    setActions(spent);
    setError(false);
    finishLevel(spent, undefined);
  }, [actions, finishLevel, refuse, setActions, setError, stuck]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = false;

      if (key === '?') {
        toggleHint();
        handled = true;
      } else if (key === 'r') {
        resetLevel();
        handled = true;
      } else if (key === 'Escape') {
        resetLevel(true);
        handled = true;
      } else if (key === '[' || key === ']') {
        stepLevel(key === '[' ? -1 : 1);
        handled = true;
      } else if (key === 'c') {
        if (level.cyclic) {
          callCycle();
          handled = true;
        }
      } else if (/^[1-9]$/.test(key)) {
        const idx = level.nodes.findIndex((n) => n.key === key);
        if (idx >= 0) {
          handled = true;
          if (lockedSet.has(idx)) {
            // already in the melody — no-op
          } else if (readySet.has(idx)) {
            lock(idx);
          } else {
            const prereq = unmetPrereq({ level, locked }, idx);
            const label = level.nodes[idx]!.label;
            refuse(
              prereq != null
                ? `«${label}» still needs «${level.nodes[prereq]!.label}»`
                : `«${label}» is not ready yet`,
              idx,
            );
          }
        }
      }

      if (handled && showIntro) setShowIntro(false);
      return handled;
    },
    [
      callCycle,
      complete,
      handleCompleteKey,
      level,
      lock,
      locked,
      lockedSet,
      readySet,
      refuse,
      resetLevel,
      setShowIntro,
      showIntro,
      stepLevel,
      toggleHint,
    ],
  );

  const value = useMemo<TopoGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      levelIndex,
      locked,
      lockedSet,
      ready,
      readySet,
      indegs,
      layers,
      mistakes,
      shake,
      calledCycle,
      stuck,
      showHint,
      resetLevel,
      toggleHint,
      handleKey,
    }),
    [
      shell,
      levelSet,
      gameId,
      levelIndex,
      locked,
      lockedSet,
      ready,
      readySet,
      indegs,
      layers,
      mistakes,
      shake,
      calledCycle,
      stuck,
      showHint,
      resetLevel,
      toggleHint,
      handleKey,
    ],
  );

  return <TopoGame.Provider value={value}>{children}</TopoGame.Provider>;
}
