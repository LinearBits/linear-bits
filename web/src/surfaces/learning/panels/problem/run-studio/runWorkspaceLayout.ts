import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { useIsMobile, useMediaQuery } from '@/lib/utils/useMediaQuery';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

/** Where the testcase console sits: under the editor, or beside it on wide screens. */
export type RunConsolePlacement = 'bottom' | 'right';

/**
 * Split positions are the divider's distance from the workspace's leading edge, in
 * percent, so a stored value means the same place whatever else is on screen.
 */
export interface RunWorkspaceLayout {
  problemPct: number;
  belowPct: number;
  besidePct: number;
  placement: RunConsolePlacement;
  /** Null until the learner opens or folds the console themselves. */
  consoleOpen: boolean | null;
}

export interface RunSplitLimits {
  min: number;
  max: number;
  default: number;
}

export const RUN_SPLIT_LIMITS = {
  problem: { min: 18, max: 42, default: 27 },
  below: { min: 28, max: 82, default: 57 },
  beside: { min: 40, max: 80, default: 66 },
} as const satisfies Record<string, RunSplitLimits>;

/** The editor's narrowest share when it sits between the problem and the console. */
const MIN_EDITOR_PCT = 22;

/** Where the dividers stand for this arrangement, and how far the console's may travel. */
export function runSplitGeometry(
  layout: RunWorkspaceLayout,
  { consoleRight, problemOpen }: { consoleRight: boolean; problemOpen: boolean },
): { style: CSSProperties; consolePct: number; consoleLimits: RunSplitLimits } {
  const { below, beside } = RUN_SPLIT_LIMITS;
  const editorStart = problemOpen ? Math.round(layout.problemPct) : 0;
  const consoleLimits = consoleRight
    ? { ...beside, min: Math.max(beside.min, editorStart + MIN_EDITOR_PCT) }
    : below;
  const consolePct = consoleRight ? Math.max(layout.besidePct, consoleLimits.min) : layout.belowPct;
  return {
    style: {
      '--run-split-problem': layout.problemPct,
      '--run-split-console': consolePct,
    } as CSSProperties,
    consolePct,
    consoleLimits,
  };
}

/** Narrower than this the console starts folded: a phone has no room for both. */
const CONSOLE_OPEN_MIN_WIDTH = 1024;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function pct(value: unknown, limits: RunSplitLimits): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return limits.default;
  return Math.min(limits.max, Math.max(limits.min, value));
}

export function normalizeRunLayout(value: unknown): RunWorkspaceLayout {
  const raw = isRecord(value) ? value : {};
  return {
    problemPct: pct(raw.problemPct, RUN_SPLIT_LIMITS.problem),
    belowPct: pct(raw.belowPct, RUN_SPLIT_LIMITS.below),
    besidePct: pct(raw.besidePct, RUN_SPLIT_LIMITS.beside),
    placement: raw.placement === 'right' ? 'right' : 'bottom',
    consoleOpen: typeof raw.consoleOpen === 'boolean' ? raw.consoleOpen : null,
  };
}

function readRunLayout(): RunWorkspaceLayout {
  return normalizeRunLayout(readStorageJson<unknown>(STORAGE_KEYS.RUN_LAYOUT, null));
}

/** Whether the console should be showing before anything has been run. */
export function readRunConsoleOpen(): boolean {
  const stored = readRunLayout().consoleOpen;
  if (stored !== null) return stored;
  return typeof window !== 'undefined' && window.innerWidth >= CONSOLE_OPEN_MIN_WIDTH;
}

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

/** Device-level layout of the Run stage. Never synced: it describes this screen. */
export function useRunWorkspaceLayout() {
  const [layout, setLayout] = useState(readRunLayout);
  const [problemOpen, setProblemOpenState] = useState(() =>
    readStorageJson<boolean>(STORAGE_KEYS.RUN_PROBLEM_COLUMN, true, isBoolean),
  );

  const patchLayout = useCallback((patch: Partial<RunWorkspaceLayout>) => {
    // Merge over what is stored, not over this render: the console's open state
    // and a drag can both settle before the next render.
    const next = normalizeRunLayout({ ...readRunLayout(), ...patch });
    writeStorageJson(STORAGE_KEYS.RUN_LAYOUT, next);
    setLayout((current) => normalizeRunLayout({ ...current, ...patch }));
  }, []);

  const setProblemOpen = useCallback((open: boolean) => {
    setProblemOpenState(open);
    writeStorageJson(STORAGE_KEYS.RUN_PROBLEM_COLUMN, open);
  }, []);

  const resetLayout = useCallback(() => {
    patchLayout({
      problemPct: RUN_SPLIT_LIMITS.problem.default,
      belowPct: RUN_SPLIT_LIMITS.below.default,
      besidePct: RUN_SPLIT_LIMITS.beside.default,
      placement: 'bottom',
    });
    setProblemOpen(true);
  }, [patchLayout, setProblemOpen]);

  return useMemo(
    () => ({ layout, patchLayout, problemOpen, setProblemOpen, resetLayout }),
    [layout, patchLayout, problemOpen, resetLayout, setProblemOpen],
  );
}

/** Below this many pixels the panes stack in one scrolling column. */
const STACK_BELOW_WIDTH = 920;

/** Whether the panes stack: a phone or tablet, or a studio panel squeezed that narrow. */
export function useRunStackedLayout(
  workspaceRef: RefObject<HTMLElement | null>,
  narrowBody: boolean,
): boolean {
  const isMobile = useIsMobile();
  const isTablet = useMediaQuery('(max-width: 1023px)');
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(workspace.parentElement ?? workspace);
    return () => observer.disconnect();
  }, [workspaceRef]);
  return narrowBody || isMobile || isTablet || (width !== null && width <= STACK_BELOW_WIDTH);
}

export type RunWorkspaceLayoutApi = ReturnType<typeof useRunWorkspaceLayout>;
