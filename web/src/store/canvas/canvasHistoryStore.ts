import { create } from 'zustand';
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { estimateRetainedBytes } from '@linear-anim/runtime/core/retainedBytes';
import { trimToNull } from '@/lib/utils/trimToNull';

export type CanvasHistorySnapshot = {
  readonly nodes: readonly PanelFlowNode[];
  readonly edges: readonly Edge[];
};

type HeavyNodeData = {
  subDoc?: NonNullable<PanelFlowNode['data']['subDoc']>;
  effectData?: unknown;
};

type KeyStack = {
  history: CanvasHistorySnapshot[];
  liveData: Map<string, HeavyNodeData>;
  liveSizes: Map<string, number>;
  liveBytes: number;
  index: number;
  /** Signature of each `history` frame, so undo/redo can name what is on screen. */
  sigs: string[];
  lastSig: string;
  /** Monotonic recency stamp for old-board eviction. */
  usedAt: number;
};

const MAX_ENTRIES = 60;
/** Cap on distinct canvas keys retained; stale keys are LRU-evicted beyond this so a
 * long session touching many canvases can't grow `stacks` without bound. */
const MAX_KEYS = 40;
const MAX_RETAINED_ELEMENTS = 12_000;
/** The active board can exceed this; old boards cannot keep accumulating payloads. */
const MAX_RETAINED_LIVE_BYTES = 12 * 1024 * 1024;

const nextTick = (stacks: Record<string, KeyStack>): number =>
  Object.values(stacks).reduce((max, stack) => Math.max(max, stack.usedAt), 0) + 1;

function emptyStack(): KeyStack {
  return {
    history: [],
    liveData: new Map(),
    liveSizes: new Map(),
    liveBytes: 0,
    index: -1,
    sigs: [],
    lastSig: '',
    usedAt: 0,
  };
}

function retainedElements(stack: KeyStack): number {
  return stack.history.reduce((total, frame) => total + frame.nodes.length + frame.edges.length, 0);
}

function releaseUnusedLiveData(stack: KeyStack): void {
  const retainedIds = new Set<string>();
  for (let i = 0; i < stack.history.length; i++) {
    const nodes = stack.history[i]!.nodes;
    for (let j = 0; j < nodes.length; j++) {
      retainedIds.add(nodes[j]!.id);
    }
  }
  for (const id of stack.liveData.keys()) {
    if (retainedIds.has(id)) continue;
    stack.liveData.delete(id);
    stack.liveBytes -= stack.liveSizes.get(id) ?? 0;
    stack.liveSizes.delete(id);
  }
}

/** Keep the active board's undo history ahead of older boards under a shared cap. */
function enforceHistoryBudget(stacks: Record<string, KeyStack>, activeKey: string): void {
  const staleKeys = Object.keys(stacks)
    .filter((key) => key !== activeKey)
    .sort((a, b) => (stacks[a]?.usedAt ?? 0) - (stacks[b]?.usedAt ?? 0));
  let keyCount = Object.keys(stacks).length;
  for (const key of staleKeys) {
    if (keyCount <= MAX_KEYS) break;
    delete stacks[key];
    keyCount -= 1;
  }

  const retained = Object.values(stacks);
  let elements = retained.reduce((total, stack) => total + retainedElements(stack), 0);
  let liveBytes = retained.reduce((total, stack) => total + stack.liveBytes, 0);
  for (const key of staleKeys) {
    if (elements <= MAX_RETAINED_ELEMENTS && liveBytes <= MAX_RETAINED_LIVE_BYTES) break;
    const stack = stacks[key];
    if (!stack) continue;
    elements -= retainedElements(stack);
    liveBytes -= stack.liveBytes;
    delete stacks[key];
  }

  const active = stacks[activeKey];
  if (!active || (elements <= MAX_RETAINED_ELEMENTS && liveBytes <= MAX_RETAINED_LIVE_BYTES)) {
    return;
  }
  const history = [...active.history];
  const sigs = [...active.sigs];
  let index = active.index;
  const bounded = {
    ...active,
    history,
    sigs,
    index,
    liveData: new Map(active.liveData),
    liveSizes: new Map(active.liveSizes),
  };
  while (
    (elements > MAX_RETAINED_ELEMENTS || bounded.liveBytes > MAX_RETAINED_LIVE_BYTES) &&
    history.length > 1
  ) {
    const oldest = history.shift()!;
    sigs.shift();
    elements -= oldest.nodes.length + oldest.edges.length;
    index = Math.max(0, index - 1);
    bounded.index = index;
    releaseUnusedLiveData(bounded);
  }
  releaseUnusedLiveData(bounded);
  stacks[activeKey] = bounded;
}

function normalizeHistoryKey(key: string): string | null {
  return trimToNull(key);
}

/**
 * History frames keep layout data, while the latest large panel payloads live
 * once per node in the stack. Undo can still restore a panel that was deleted.
 */
function cloneNode(node: PanelFlowNode): PanelFlowNode {
  const data = { ...node.data };
  delete data.subDoc;
  delete data.effectData;
  return {
    ...node,
    data,
    position: { ...node.position },
    ...(node.measured ? { measured: { ...node.measured } } : {}),
    ...(node.style ? { style: { ...node.style } } : {}),
  };
}

function cloneSnapshot(
  snapshot: CanvasHistorySnapshot,
  liveData?: Map<string, HeavyNodeData>,
): { nodes: PanelFlowNode[]; edges: Edge[] } {
  return {
    nodes: snapshot.nodes.map((node) => {
      const copy = cloneNode(node);
      const live = liveData?.get(node.id);
      return live ? { ...copy, data: { ...copy.data, ...live } } : copy;
    }),
    edges: snapshot.edges.map((edge) => ({ ...edge })),
  };
}

function heavyDataOf(node: PanelFlowNode): HeavyNodeData | null {
  const data: HeavyNodeData = {};
  if (node.data.subDoc !== undefined) data.subDoc = node.data.subDoc;
  if ('effectData' in node.data) data.effectData = node.data.effectData;
  return Object.keys(data).length > 0 ? data : null;
}

function liveDataChanged(stack: KeyStack, nodes: readonly PanelFlowNode[]): boolean {
  return nodes.some((node) => {
    const data = heavyDataOf(node);
    const previous = stack.liveData.get(node.id);
    if (!data || !previous) return !data !== !previous;
    return previous.subDoc !== data.subDoc || previous.effectData !== data.effectData;
  });
}

/** The stack with each present node's latest panel payload; deleted panels keep their last one. */
function withLiveData(stack: KeyStack, nodes: readonly PanelFlowNode[]): KeyStack {
  const liveData = new Map(stack.liveData);
  const liveSizes = new Map(stack.liveSizes);
  let liveBytes = stack.liveBytes;
  for (const node of nodes) {
    const data = heavyDataOf(node);
    const oldSize = liveSizes.get(node.id) ?? 0;
    if (data) {
      const previous = liveData.get(node.id);
      const size =
        previous && previous.subDoc === data.subDoc && previous.effectData === data.effectData
          ? oldSize
          : estimateRetainedBytes(data, MAX_RETAINED_LIVE_BYTES);
      liveData.set(node.id, data);
      liveSizes.set(node.id, size);
      liveBytes += size - oldSize;
    } else {
      liveData.delete(node.id);
      liveSizes.delete(node.id);
      liveBytes -= oldSize;
    }
  }
  return { ...stack, liveData, liveSizes, liveBytes };
}

interface CanvasHistoryState {
  stacks: Record<string, KeyStack>;
  record: (
    key: string,
    sig: string,
    nodes: readonly PanelFlowNode[],
    edges: readonly Edge[],
  ) => boolean;
  undo: (key: string) => CanvasHistorySnapshot | null;
  redo: (key: string) => CanvasHistorySnapshot | null;
  reset: (key: string, lastSig?: string) => void;
  retire: (key: string) => void;
  canUndo: (key: string) => boolean;
  canRedo: (key: string) => boolean;
  indexOf: (key: string) => number;
  historyLength: (key: string) => number;
}

export const useCanvasHistoryStore = create<CanvasHistoryState>((set, get) => ({
  stacks: {},

  record(key, sig, nodes, edges) {
    const normalizedKey = normalizeHistoryKey(key);
    if (!normalizedKey) return false;
    const normalizedSig = sig.trim();
    const stacks = { ...get().stacks };
    const stack = stacks[normalizedKey] ?? emptyStack();
    if (normalizedSig === stack.lastSig) {
      // Content edits leave the layout signature alone. Without this, undoing
      // a later delete restored the panel's content from the last layout change.
      if (stacks[normalizedKey] && liveDataChanged(stack, nodes)) {
        stacks[normalizedKey] = withLiveData(stack, nodes);
        releaseUnusedLiveData(stacks[normalizedKey]);
        enforceHistoryBudget(stacks, normalizedKey);
        set({ stacks });
      }
      return false;
    }
    const snap = cloneSnapshot({ nodes, edges });
    const trimmed = stack.history.slice(0, stack.index + 1);
    const sigs = stack.sigs.slice(0, stack.index + 1);
    trimmed.push(snap);
    sigs.push(normalizedSig);
    if (trimmed.length > MAX_ENTRIES) {
      trimmed.shift();
      sigs.shift();
    }
    stacks[normalizedKey] = {
      ...withLiveData(stack, nodes),
      history: trimmed,
      index: trimmed.length - 1,
      sigs,
      lastSig: normalizedSig,
      usedAt: nextTick(stacks),
    };
    releaseUnusedLiveData(stacks[normalizedKey]);
    enforceHistoryBudget(stacks, normalizedKey);
    set({ stacks });
    return true;
  },

  undo(key) {
    const normalizedKey = normalizeHistoryKey(key);
    if (!normalizedKey) return null;
    const stack = get().stacks[normalizedKey];
    if (!stack || stack.index <= 0) return null;
    const nextIdx = stack.index - 1;
    const snap = stack.history[nextIdx];
    if (!snap) return null;
    const stacks = { ...get().stacks };
    // The restored frame is what is on screen now: recording it again would
    // push a duplicate and cut off the redo branch.
    stacks[normalizedKey] = {
      ...stack,
      index: nextIdx,
      lastSig: stack.sigs[nextIdx] ?? '',
      usedAt: nextTick(stacks),
    };
    set({ stacks });
    return cloneSnapshot(snap, stack.liveData);
  },

  redo(key) {
    const normalizedKey = normalizeHistoryKey(key);
    if (!normalizedKey) return null;
    const stack = get().stacks[normalizedKey];
    if (!stack || stack.index >= stack.history.length - 1) return null;
    const nextIdx = stack.index + 1;
    const snap = stack.history[nextIdx];
    if (!snap) return null;
    const stacks = { ...get().stacks };
    // The restored frame is what is on screen now: recording it again would
    // push a duplicate and cut off the redo branch.
    stacks[normalizedKey] = {
      ...stack,
      index: nextIdx,
      lastSig: stack.sigs[nextIdx] ?? '',
      usedAt: nextTick(stacks),
    };
    set({ stacks });
    return cloneSnapshot(snap, stack.liveData);
  },

  reset(key: string, lastSig = '') {
    const normalizedKey = normalizeHistoryKey(key);
    if (!normalizedKey) return;
    const stacks = { ...get().stacks };
    stacks[normalizedKey] = { ...emptyStack(), lastSig: lastSig.trim(), usedAt: nextTick(stacks) };
    enforceHistoryBudget(stacks, normalizedKey);
    set({ stacks });
  },

  retire(key) {
    const normalizedKey = normalizeHistoryKey(key);
    if (!normalizedKey) return;
    const stacks = get().stacks;
    const stack = stacks[normalizedKey];
    if (!stack) return;
    if (
      stack.liveBytes <= MAX_RETAINED_LIVE_BYTES &&
      retainedElements(stack) <= MAX_RETAINED_ELEMENTS
    ) {
      return;
    }
    const remaining = { ...stacks };
    delete remaining[normalizedKey];
    set({ stacks: remaining });
  },

  canUndo(key) {
    const normalizedKey = normalizeHistoryKey(key);
    const stack = normalizedKey ? get().stacks[normalizedKey] : null;
    return !!stack && stack.index > 0;
  },

  canRedo(key) {
    const normalizedKey = normalizeHistoryKey(key);
    const stack = normalizedKey ? get().stacks[normalizedKey] : null;
    return !!stack && stack.index >= 0 && stack.index < stack.history.length - 1;
  },

  indexOf(key) {
    const normalizedKey = normalizeHistoryKey(key);
    return normalizedKey ? (get().stacks[normalizedKey]?.index ?? -1) : -1;
  },

  historyLength(key) {
    const normalizedKey = normalizeHistoryKey(key);
    return normalizedKey ? (get().stacks[normalizedKey]?.history.length ?? 0) : 0;
  },
}));

/**
 * Granular reactive selector for whether undo is available on the specified canvas.
 * Only re-renders when this specific canvas's canUndo boolean changes.
 */
export function useCanvasCanUndo(key: string): boolean {
  return useCanvasHistoryStore((state) => {
    const normalizedKey = normalizeHistoryKey(key);
    const stack = normalizedKey ? state.stacks[normalizedKey] : null;
    return Boolean(stack && stack.index > 0);
  });
}

/**
 * Granular reactive selector for whether redo is available on the specified canvas.
 * Only re-renders when this specific canvas's canRedo boolean changes.
 */
export function useCanvasCanRedo(key: string): boolean {
  return useCanvasHistoryStore((state) => {
    const normalizedKey = normalizeHistoryKey(key);
    const stack = normalizedKey ? state.stacks[normalizedKey] : null;
    return Boolean(stack && stack.index >= 0 && stack.index < stack.history.length - 1);
  });
}

/**
 * Granular reactive selector for the history length of the specified canvas.
 */
export function useCanvasHistoryLength(key: string): number {
  return useCanvasHistoryStore((state) => {
    const normalizedKey = normalizeHistoryKey(key);
    return normalizedKey ? (state.stacks[normalizedKey]?.history.length ?? 0) : 0;
  });
}

/**
 * Stable, non-subscribing action dispatchers for canvas history.
 * Using these avoids creating unnecessary re-render subscriptions for static actions.
 */
export const canvasHistoryActions = {
  record: (
    key: string,
    sig: string,
    nodes: readonly PanelFlowNode[],
    edges: readonly Edge[],
  ): boolean => useCanvasHistoryStore.getState().record(key, sig, nodes, edges),
  undo: (key: string): CanvasHistorySnapshot | null => useCanvasHistoryStore.getState().undo(key),
  redo: (key: string): CanvasHistorySnapshot | null => useCanvasHistoryStore.getState().redo(key),
  reset: (key: string, lastSig?: string): void =>
    useCanvasHistoryStore.getState().reset(key, lastSig),
  retire: (key: string): void => useCanvasHistoryStore.getState().retire(key),
} as const;
