import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Frame } from '@/core/types';

/** Replay engine state — separated from canvas graph (Strudel dual-store pattern). */
interface ReplayState {
  trace: string;
  speed: number;
  transformedFrames: readonly Frame[];
  chainPaused: boolean;
}

interface ReplayActions {
  setTrace: (t: string) => void;
  setSpeed: (s: number) => void;
  setTransformedFrames: (f: readonly Frame[]) => void;
  setChainPaused: (p: boolean) => void;
}

interface ReplayStore extends ReplayState, ReplayActions {}

const Ctx = createContext<ReplayStore | null>(null);
const ActionsCtx = createContext<ReplayActions | null>(null);

const DEFAULT_SPEED = 0.5;
const MIN_SPEED = 0.25;
const MAX_SPEED = 4;

function normalizeReplaySpeed(speed: number): number {
  if (!Number.isFinite(speed)) return DEFAULT_SPEED;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
}

function normalizeFrames(frames: readonly Frame[]): Frame[] {
  return Array.isArray(frames) ? frames.slice() : [];
}

/** Same frames in the same order — the provider value need not change. */
function sameFrames(previous: readonly Frame[], next: readonly Frame[]): boolean {
  if (!Array.isArray(next) || previous.length !== next.length) return false;
  return previous.every((frame, index) => frame === next[index]);
}

export function ReplayStoreProvider({ children }: { children: ReactNode }): ReactNode {
  const [trace, setTraceState] = useState('');
  const [speed, setSpeedState] = useState(DEFAULT_SPEED);
  const [transformedFrames, setTransformedFramesState] = useState<Frame[]>([]);
  const [chainPaused, setChainPausedState] = useState(false);

  const setTrace = useCallback((next: string) => {
    setTraceState(next);
  }, []);

  const setSpeed = useCallback((next: number) => {
    setSpeedState(normalizeReplaySpeed(next));
  }, []);

  // The copy made every call a new value, so a rebuild that produced the same
  // frames (an empty graph, an unchanged trace) still re-rendered every consumer.
  const setTransformedFrames = useCallback((next: readonly Frame[]) => {
    setTransformedFramesState((previous) =>
      sameFrames(previous, next) ? previous : normalizeFrames(next),
    );
  }, []);

  const setChainPaused = useCallback((next: boolean) => {
    setChainPausedState(next === true);
  }, []);

  const actions = useMemo<ReplayActions>(
    () => ({ setTrace, setSpeed, setTransformedFrames, setChainPaused }),
    [setTrace, setSpeed, setTransformedFrames, setChainPaused],
  );

  const value = useMemo<ReplayStore>(
    () => ({
      trace,
      speed,
      transformedFrames,
      chainPaused,
      ...actions,
    }),
    [trace, speed, transformedFrames, chainPaused, actions],
  );

  return (
    <ActionsCtx.Provider value={actions}>
      <Ctx.Provider value={value}>{children}</Ctx.Provider>
    </ActionsCtx.Provider>
  );
}

export function useReplayActionsOptional(): ReplayActions | null {
  return useContext(ActionsCtx);
}

export function useReplayStore(): ReplayStore {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useReplayStore must be used inside ReplayStoreProvider');
  return ctx;
}

export function useReplayStoreOptional(): ReplayStore | null {
  return useContext(Ctx);
}
