import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { markLevelComplete, useVimProgress, type VimProgress } from '@/store/vim/vimProgress';
import {
  VIM_LEVELS,
  VIM_LEVEL_IDS,
  getVimLevel,
  nextLevelId,
  newMotionsForLevel,
  starsForMoves,
  type VimLevel,
} from '../engine/levels';
import { createInputMachine, machineEcho, processKey, type InputMachine } from '../engine/vimInput';
import {
  applyMotion,
  motionAllowed,
  type MazeGrid,
  type Pos,
  type VimMotionKind,
} from '../engine/vimMotions';
import { useVimLevelSync } from './useVimLevelSync';

function posKey([r, c]: Pos) {
  return `${r},${c}`;
}

/**
 * Level, phase flags and actions — changes a few times per level. Kept apart from
 * the per-keystroke fields so the dojo frame and level sidebar do not re-render on
 * every h/j/k/l.
 */
export interface VimGameContextValue {
  levelId: string;
  level: VimLevel;
  grid: MazeGrid;
  progress: VimProgress;
  complete: boolean;
  showHint: boolean;
  newKeys: VimMotionKind[];
  nextId: string | null;
  completedCount: number;
  selectLevel: (id: string) => void;
  resetLevel: (keepHint?: boolean) => void;
  toggleHint: () => void;
  recordKeyPress: (label: string) => void;
  handleKey: (key: string) => void;
  mazeFocusRef: React.MutableRefObject<HTMLDivElement | null>;
}

/** State that moves with every keystroke. */
interface VimPlayContextValue {
  cursor: Pos;
  visited: Set<string>;
  moves: number;
  echo: string;
  inputMachine: InputMachine;
  message: string | undefined;
  error: boolean;
  shake: boolean;
  lastMotionOk: boolean;
  prevKey: string | null;
  currentKey: string | null;
  /** Counts presses, so a repeat of the same key is still a new press. */
  keyPressCount: number;
}

type KeyPresses = { prev: string | null; current: string | null; count: number };

const NO_KEY_PRESSES: KeyPresses = { prev: null, current: null, count: 0 };

const VimGameContext = createContext<VimGameContextValue | null>(null);
const VimPlayContext = createContext<VimPlayContextValue | null>(null);

export function VimGameProvider({ children }: { children: ReactNode }) {
  const mazeFocusRef = useRef<HTMLDivElement | null>(null);

  const { levelId, selectLevel } = useVimLevelSync({
    levelIds: VIM_LEVEL_IDS,
    hasLevel: (id) => Boolean(getVimLevel(id)),
  });
  const progress = useVimProgress();
  const level = useMemo(() => getVimLevel(levelId) ?? VIM_LEVELS[0]!, [levelId]);
  const grid = useMemo(() => level.grid.map((row) => row.replace(/@/g, '.')), [level]);

  const [cursor, setCursor] = useState<Pos>(() => [...level.start] as Pos);
  const [visited, setVisited] = useState<Set<string>>(() => new Set([posKey(level.start)]));
  const [moves, setMoves] = useState(0);
  const [echo, setEcho] = useState('');
  const [inputMachine, setInputMachine] = useState<InputMachine>(createInputMachine);
  const [message, setMessage] = useState<string | undefined>();
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(false);
  const [complete, setComplete] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [lastMotionOk, setLastMotionOk] = useState(false);
  const [keyPresses, setKeyPresses] = useState<KeyPresses>(NO_KEY_PRESSES);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const motionOkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      if (motionOkTimer.current) clearTimeout(motionOkTimer.current);
    },
    [],
  );

  const recordKeyPress = useCallback((label: string) => {
    setKeyPresses((keys) => ({ prev: keys.current, current: label, count: keys.count + 1 }));
  }, []);

  const resetLevel = useCallback(
    (keepHint = false) => {
      if (shakeTimer.current) {
        clearTimeout(shakeTimer.current);
        shakeTimer.current = null;
      }
      if (motionOkTimer.current) {
        clearTimeout(motionOkTimer.current);
        motionOkTimer.current = null;
      }
      setCursor([...level.start] as Pos);
      setVisited(new Set([posKey(level.start)]));
      setMoves(0);
      setEcho('');
      setMessage(undefined);
      setError(false);
      setShake(false);
      setComplete(false);
      setLastMotionOk(false);
      setKeyPresses(NO_KEY_PRESSES);
      if (!keepHint) setShowHint(false);
      setInputMachine(createInputMachine());
    },
    [level],
  );

  const toggleHint = useCallback(() => setShowHint((h) => !h), []);

  // Reset while rendering, not in an effect: the goal effect below runs in the
  // same commit and saw the previous level's cursor and move count against the
  // new level's goal, marking it complete with an impossible best (dojo games
  // use useLevelScopedState for the same reason).
  const [playLevelId, setPlayLevelId] = useState(levelId);
  if (playLevelId !== levelId) {
    setPlayLevelId(levelId);
    resetLevel();
  }

  useEffect(() => {
    mazeFocusRef.current?.focus();
  }, [levelId]);

  const atGoal = cursor[0] === level.goal[0] && cursor[1] === level.goal[1];

  useEffect(() => {
    if (atGoal && !complete) {
      setComplete(true);
      setMessage('Complete!');
      setError(false);
      markLevelComplete(level.id, moves, starsForMoves(moves, level.parMoves));
    }
  }, [atGoal, complete, level.id, level.parMoves, moves]);

  const handleKeyImpl = (key: string) => {
    if (complete) {
      if (key === 'Enter') {
        const next = nextLevelId(level.id);
        if (next) selectLevel(next);
        return;
      }
      if (key === 'r' || key === 'Escape') resetLevel();
      return;
    }

    if (key === 'Enter') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
      setMessage('Use h j k l');
      setError(true);
      setLastMotionOk(false);
      return;
    }

    // 'gg' arrives as one composite key from the touch pad.
    const action =
      key === 'gg'
        ? processKey({ countStr: inputMachine.countStr, pending: 'g' }, 'g')
        : processKey(inputMachine, key);

    if (action.type === 'hint') {
      toggleHint();
      return;
    }

    if (action.type === 'reset') {
      resetLevel(true);
      setMessage('Reset');
      setError(false);
      return;
    }

    if (action.type === 'restart') {
      resetLevel();
      setMessage(undefined);
      setError(false);
      return;
    }

    if (action.type === 'partial') {
      setInputMachine(action.machine);
      setEcho(machineEcho(action.machine));
      return;
    }

    if (action.type === 'none') {
      if (inputMachine.pending || inputMachine.countStr) {
        setInputMachine(createInputMachine());
        setEcho('');
      }
      return;
    }

    if (action.type === 'motion') {
      setInputMachine(createInputMachine());

      if (!motionAllowed(action.motion.kind, level.allowed)) {
        setMessage(`${action.display} unlocks in a later level`);
        setError(true);
        setShake(true);
        setLastMotionOk(false);
        if (shakeTimer.current) clearTimeout(shakeTimer.current);
        shakeTimer.current = setTimeout(() => setShake(false), 300);
        return;
      }

      const next = applyMotion(grid, cursor, action.motion);
      if (!next) {
        setMessage('Blocked');
        setError(true);
        setShake(true);
        setLastMotionOk(false);
        if (shakeTimer.current) clearTimeout(shakeTimer.current);
        shakeTimer.current = setTimeout(() => setShake(false), 300);
        setEcho(action.display);
        return;
      }

      setCursor(next);
      const nextKey = posKey(next);
      setVisited((v) => (v.has(nextKey) ? v : new Set(v).add(nextKey)));
      setMoves((m) => m + 1);
      setEcho(action.display);
      setMessage(undefined);
      setError(false);
      setLastMotionOk(true);
      if (motionOkTimer.current) clearTimeout(motionOkTimer.current);
      motionOkTimer.current = setTimeout(() => setLastMotionOk(false), 400);
    }
  };
  // Stable identity for the meta context: the handler reads the latest render's state.
  const handleKeyRef = useRef(handleKeyImpl);
  handleKeyRef.current = handleKeyImpl;
  const handleKey = useCallback((key: string) => handleKeyRef.current(key), []);

  const nextId = nextLevelId(level.id);
  const newKeys = useMemo(() => newMotionsForLevel(level), [level]);
  const completedCount = useMemo(
    () => VIM_LEVEL_IDS.filter((id) => progress.levels[id]?.completed).length,
    [progress],
  );

  const game = useMemo<VimGameContextValue>(
    () => ({
      levelId,
      level,
      grid,
      progress,
      complete,
      showHint,
      newKeys,
      nextId,
      completedCount,
      selectLevel,
      resetLevel,
      toggleHint,
      recordKeyPress,
      handleKey,
      mazeFocusRef,
    }),
    [
      levelId,
      level,
      grid,
      progress,
      complete,
      showHint,
      newKeys,
      nextId,
      completedCount,
      selectLevel,
      resetLevel,
      toggleHint,
      recordKeyPress,
      handleKey,
    ],
  );

  const play = useMemo<VimPlayContextValue>(
    () => ({
      cursor,
      visited,
      moves,
      echo: echo || machineEcho(inputMachine),
      inputMachine,
      message,
      error,
      shake,
      lastMotionOk,
      prevKey: keyPresses.prev,
      currentKey: keyPresses.current,
      keyPressCount: keyPresses.count,
    }),
    [cursor, visited, moves, echo, inputMachine, message, error, shake, lastMotionOk, keyPresses],
  );

  return (
    <VimGameContext.Provider value={game}>
      <VimPlayContext.Provider value={play}>{children}</VimPlayContext.Provider>
    </VimGameContext.Provider>
  );
}

export function useVimGame(): VimGameContextValue {
  const ctx = useContext(VimGameContext);
  if (!ctx) throw new Error('useVimGame must be used within VimGameProvider');
  return ctx;
}

export function useVimPlay(): VimPlayContextValue {
  const ctx = useContext(VimPlayContext);
  if (!ctx) throw new Error('useVimPlay must be used within VimGameProvider');
  return ctx;
}
