import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  dojoCompletedCount,
  dojoScopedStarTotal,
  firstIncompleteDojoLevelId,
  getDojoProgressStore,
  isDojoLevelUnlocked,
  type DojoProgress,
} from '@/store/dojo/dojoProgress';
import { playDojoError, playDojoFanfare, playDojoSuccess } from '@/store/dojo/dojoAudio';
import { recordEngagement } from '@/lib/analytics/engagement';
import { starsForMoves } from './shared';
import { useDojoLevelSync } from './useDojoLevelSync';

const SHAKE_MS = 300;
const SHAKE_CLASS = 'vim-maze-cursor--shake';

export interface DojoGameShellOptions<L extends { id: string; par: number }> {
  gameId: string;
  levels: readonly L[];
  levelIds: readonly string[];
  getLevel: (id: string) => L | undefined;
  nextLevelId: (id: string) => string | null;
}

export interface DojoGameShell<L> {
  levelId: string;
  level: L;
  progress: DojoProgress;
  actions: number;
  setActions: Dispatch<SetStateAction<number>>;
  message: string | undefined;
  setMessage: Dispatch<SetStateAction<string | undefined>>;
  error: boolean;
  setError: Dispatch<SetStateAction<boolean>>;
  /**
   * Callback ref for the stage root, attached by every page that renders
   * DojoStage. A refused key shakes the stage's `data-dojo-shake` markers on
   * the DOM, so a purely cosmetic cue never re-renders the board.
   */
  shakeRef: (element: Element | null) => void;
  complete: boolean;
  showIntro: boolean;
  setShowIntro: Dispatch<SetStateAction<boolean>>;
  nextId: string | null;
  completedCount: number;
  /** Stars over every persisted entry — the frame's footer total. */
  totalStars: number;
  selectLevel: (id: string) => void;
  dismissIntro: () => void;
  /**
   * Shake the markers set to `data-dojo-shake` (true), or, given a key, only
   * the markers carrying that key — a game that shakes the one refused node.
   */
  triggerShake: (key?: string | number) => void;
  /** A wrong action is a mistake: it still costs an action, per the dojo rules. */
  failAction: (msg: string) => void;
  /**
   * Complete the level: message, success arpeggio, and persisted stars. Games
   * whose win *is* a sound — toposort plays the locked order back as a melody —
   * pass their own chime so the two do not fire over each other.
   */
  finishLevel: (spent: number, msg: string | undefined, chime?: () => void) => void;
  /** Clears the shared shell state; callers reset their own game state on top. */
  resetShell: () => void;
  /** Move to the previous/next level if it is unlocked (the `[`/`]` keys). */
  stepLevel: (dir: -1 | 1) => void;
  /** Standard post-win keys: Enter advances, r/Escape resets via `reset`. */
  handleCompleteKey: (key: string, reset: () => void) => boolean;
}

/**
 * Shared plumbing for dojo game providers: level sync + progress, the
 * action/message/error/complete/intro state machine, the refused-key shake, and
 * the standard fail/finish/reset/level-step transitions. Game rules stay in each
 * provider.
 */
export function useDojoGameShell<L extends { id: string; par: number }>(
  opts: DojoGameShellOptions<L>,
): DojoGameShell<L> {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  // `dojo_started` is recorded once by the dialog store when a game opens (it
  // also covers Vim, which has no shell); recording it here too doubled it.
  const store = getDojoProgressStore(opts.gameId);

  const { levelId, selectLevel } = useDojoLevelSync({
    gameId: opts.gameId,
    levelIds: opts.levelIds,
    hasLevel: (id) => Boolean(optsRef.current.getLevel(id)),
    readProgress: () => store.read(),
    firstIncomplete: firstIncompleteDojoLevelId,
  });
  const progress = store.use();
  const { getLevel, levels } = opts;
  const level = useMemo(() => getLevel(levelId) ?? levels[0]!, [levelId, getLevel, levels]);
  const levelRef = useRef(level);
  levelRef.current = level;

  const [actions, setActions] = useState(0);
  const [message, setMessage] = useState<string | undefined>();
  const [error, setError] = useState(false);
  const [complete, setComplete] = useState(false);
  const showIntro = false;
  const setShowIntro = useCallback<Dispatch<SetStateAction<boolean>>>(() => {}, []);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageRef = useRef<Element | null>(null);
  const shaking = useRef<Element[]>([]);

  // Every provider resets this state when the level changes, but from an
  // effect — after a render in which the level just left was still `complete`,
  // so its completion card painted against the new level's board. Resetting
  // during render (see useLevelScopedState) means no child sees that pair.
  const [shellLevelId, setShellLevelId] = useState(levelId);
  if (shellLevelId !== levelId) {
    setShellLevelId(levelId);
    setActions(0);
    setMessage(undefined);
    setError(false);
    setComplete(false);
  }

  const shakeRef = useCallback((element: Element | null) => {
    stageRef.current = element;
  }, []);

  const stopShake = useCallback(() => {
    if (shakeTimer.current) clearTimeout(shakeTimer.current);
    shakeTimer.current = null;
    for (const element of shaking.current) element.classList.remove(SHAKE_CLASS);
    shaking.current = [];
  }, []);

  const triggerShake = useCallback(
    (key?: string | number) => {
      const stage = stageRef.current;
      if (!stage) return;
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      const marker = key === undefined ? 'true' : String(key);
      const targets = Array.from(stage.querySelectorAll('[data-dojo-shake]')).filter(
        (element) => element.getAttribute('data-dojo-shake') === marker,
      );
      for (const element of shaking.current) {
        if (!targets.includes(element)) element.classList.remove(SHAKE_CLASS);
      }
      // Batch class removals, trigger a single reflow only when any target needs
      // restarting, then add SHAKE_CLASS across all targets (avoids N reflows).
      let needsReflow = false;
      for (const element of targets) {
        if (element.classList.contains(SHAKE_CLASS)) {
          element.classList.remove(SHAKE_CLASS);
          needsReflow = true;
        }
      }
      if (needsReflow) stage.getBoundingClientRect();
      for (const element of targets) {
        element.classList.add(SHAKE_CLASS);
      }
      shaking.current = targets;
      shakeTimer.current = setTimeout(stopShake, SHAKE_MS);
    },
    [stopShake],
  );

  useEffect(() => stopShake, [stopShake]);

  const failAction = useCallback(
    (msg: string) => {
      playDojoError();
      triggerShake();
      setError(true);
      setMessage(msg);
      setActions((a) => a + 1);
    },
    [triggerShake],
  );

  const finishLevel = useCallback(
    (spent: number, msg: string | undefined, chime: () => void = playDojoSuccess) => {
      setComplete(true);
      setMessage(msg);
      // An at-par win upgrades the arpeggio to the fanfare. Both run the same
      // notes a beat apart, so layering them sounded like a double trigger.
      if (chime === playDojoSuccess && spent <= level.par) playDojoFanfare();
      else chime();
      store.markLevelComplete(level.id, spent, starsForMoves(spent, level.par));
      recordEngagement('dojo_completed', {
        section: 'dojo',
        feature: 'dojo',
        contentId: optsRef.current.gameId,
      });
    },
    [level.id, level.par, store],
  );

  const resetShell = useCallback(() => {
    stopShake();
    setActions(0);
    setMessage(undefined);
    setError(false);
    setComplete(false);
  }, [stopShake]);

  const dismissIntro = useCallback(() => {}, []);

  const stepLevel = useCallback(
    (dir: -1 | 1) => {
      const { levelIds } = optsRef.current;
      const idx = levelIds.indexOf(levelRef.current.id) + dir;
      const target = levelIds[idx];
      if (target && isDojoLevelUnlocked(levelIds, idx, store.read())) selectLevel(target);
    },
    [selectLevel, store],
  );

  const handleCompleteKey = useCallback(
    (key: string, reset: () => void): boolean => {
      if (key === 'Enter') {
        const next = optsRef.current.nextLevelId(levelRef.current.id);
        if (!next) return false;
        selectLevel(next);
        return true;
      }
      if (key === 'r' || key === 'Escape') {
        reset();
        return true;
      }
      return false;
    },
    [selectLevel],
  );

  const nextId = opts.nextLevelId(level.id);
  const { levelIds } = opts;
  const completedCount = useMemo(
    () => dojoCompletedCount(levelIds, progress),
    [levelIds, progress],
  );
  // Scoped to this game's levels: keys from a retired level set pushed the
  // footer past its own maximum.
  const totalStars = useMemo(() => dojoScopedStarTotal(levelIds, progress), [levelIds, progress]);

  return useMemo(
    () => ({
      levelId,
      level,
      progress,
      actions,
      setActions,
      message,
      setMessage,
      error,
      setError,
      shakeRef,
      complete,
      showIntro,
      setShowIntro,
      nextId,
      completedCount,
      totalStars,
      selectLevel,
      dismissIntro,
      triggerShake,
      failAction,
      finishLevel,
      resetShell,
      stepLevel,
      handleCompleteKey,
    }),
    [
      levelId,
      level,
      progress,
      actions,
      message,
      error,
      shakeRef,
      complete,
      showIntro,
      setShowIntro,
      nextId,
      completedCount,
      totalStars,
      selectLevel,
      dismissIntro,
      triggerShake,
      failAction,
      finishLevel,
      resetShell,
      stepLevel,
      handleCompleteKey,
    ],
  );
}
