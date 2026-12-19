import { useEffect, useMemo, useRef, useState } from 'react';
import type { Edge, Node } from '@xyflow/react';
import type { Frame } from '@/core/types';
import { generateTrace, transformFramesForGraph, type WorkflowNode } from '@/lib/canvas';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { useReplayActionsOptional } from '@/store/replay';
import { STORAGE_KEYS } from '@/store/storageKeys';

const DEBOUNCE_MS = 150;

export interface WorkflowRunnerInput {
  baseFrames: Frame[];
  nodes: Node[];
  edges: Edge[];
  /** Immediate re-run (tempo / scale changes). */
  immediate?: boolean;
}

function canvasPerfEnabled(): boolean {
  if (!import.meta.env.DEV) return false;
  const store = safeLocalStorage();
  if (!store) return false;
  return store.getItem(STORAGE_KEYS.CANVAS_PERF_MARKS) === '1';
}

/** Topology + effect/run data only — ignores drag position / selection noise. */
function workflowGraphSig(nodes: readonly Node[], edges: readonly Edge[]): string {
  let sig = `${nodes.length}:${edges.length}`;
  for (const n of nodes) {
    const data = n.data as
      | { effectId?: string; effectData?: unknown; runState?: string }
      | undefined;
    sig += `|${n.id}:${n.type ?? ''}:${data?.effectId ?? ''}:${data?.runState ?? ''}`;
    if (data?.effectData != null) {
      const ed = data.effectData;
      if (typeof ed !== 'object') {
        sig += `:${String(ed)}`;
      } else {
        // Cheap key/value digest for plain effect params (no nested JSON.stringify of nodes).
        for (const key of Object.keys(ed as object).sort()) {
          const v = (ed as Record<string, unknown>)[key];
          sig += `:${key}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`;
        }
      }
    }
  }
  for (const e of edges) {
    sig += `|${e.id}:${e.source}>${e.target}`;
  }
  return sig;
}

function workflowGraphNodes(nodes: readonly Node[]): WorkflowNode[] {
  return nodes.map((node) => {
    const data = node.data as
      | { effectId?: string; effectData?: unknown; runState?: string }
      | undefined;
    return {
      id: node.id,
      ...(node.type ? { type: node.type } : {}),
      position: { x: 0, y: 0 },
      data: {
        ...(data?.effectId !== undefined ? { effectId: data.effectId } : {}),
        ...(data?.effectData !== undefined ? { effectData: data.effectData } : {}),
        ...(data?.runState !== undefined ? { runState: data.runState } : {}),
      },
    };
  });
}

function workflowGraphEdges(edges: readonly Edge[]): Edge[] {
  return edges.map(({ id, source, target }) => ({ id, source, target }));
}

/**
 * Debounced workflow runner — re-transforms frames when graph or input changes.
 * Strudel's useWorkflowRunner analogue for LinearBits.
 */
export function useWorkflowRunner({
  baseFrames,
  nodes,
  edges,
  immediate,
}: WorkflowRunnerInput): Frame[] {
  const replay = useReplayActionsOptional();
  const debounceRef = useRef<number | null>(null);
  const graphRef = useRef<{ nodes: WorkflowNode[]; edges: Edge[]; sig: string } | null>(null);
  const [transformed, setTransformed] = useState<Frame[]>(baseFrames);
  // The base frames `transformed` was built from. A ref, not state: callers that
  // pass a fresh array per render must not turn every rebuild into a re-render.
  const builtFromRef = useRef(baseFrames);
  const setReplayFrames = replay?.setTransformedFrames;
  const setReplayTrace = replay?.setTrace;
  const setReplayChainPaused = replay?.setChainPaused;

  // React Flow hands back a fresh `nodes` array on every drag frame; topology
  // cannot change mid-drag, so keep the last signature until the drag settles
  // (the same guard useCanvasHistory and canvasDoc's docSignature apply).
  const dragging = nodes.some((n) => n.dragging);
  const graphSig = useMemo(
    () =>
      dragging && graphRef.current?.sig ? graphRef.current.sig : workflowGraphSig(nodes, edges),
    [nodes, edges, dragging],
  );
  if (graphRef.current?.sig !== graphSig) {
    graphRef.current = {
      nodes: workflowGraphNodes(nodes),
      edges: workflowGraphEdges(edges),
      sig: graphSig,
    };
  }
  const stableNodes = graphRef.current!.nodes;
  const stableEdges = graphRef.current!.edges;

  const { runStates, chainPaused } = useMemo(() => {
    const map = new Map<string, 'running' | 'paused' | 'stopped'>();
    let paused = false;
    for (const n of stableNodes) {
      const rs = (n.data as { runState?: string })?.runState;
      if (rs === 'running' || rs === 'paused' || rs === 'stopped') {
        map.set(n.id, rs);
        if (rs === 'paused') paused = true;
      }
    }
    return { runStates: map, chainPaused: paused };
  }, [stableNodes]);

  const workflowNodes = stableNodes;

  useEffect(() => {
    const rebuild = () => {
      debounceRef.current = null;

      const mark = canvasPerfEnabled();
      if (mark) performance.mark('workflow-rebuild-start');
      const frames = transformFramesForGraph(baseFrames, workflowNodes, stableEdges, runStates);
      if (mark) {
        performance.mark('workflow-rebuild-end');
        try {
          performance.measure('workflow-rebuild', 'workflow-rebuild-start', 'workflow-rebuild-end');
        } catch {
          /* overlapping marks */
        } finally {
          performance.clearMarks('workflow-rebuild-start');
          performance.clearMarks('workflow-rebuild-end');
          performance.clearMeasures('workflow-rebuild');
        }
      }

      if (mark) performance.mark('workflow-trace-start');
      const trace = generateTrace(frames, workflowNodes, stableEdges, { chainPaused });
      if (mark) {
        performance.mark('workflow-trace-end');
        try {
          performance.measure('workflow-trace', 'workflow-trace-start', 'workflow-trace-end');
        } catch {
          /* overlapping marks */
        } finally {
          performance.clearMarks('workflow-trace-start');
          performance.clearMarks('workflow-trace-end');
          performance.clearMeasures('workflow-trace');
        }
      }

      builtFromRef.current = baseFrames;
      setTransformed(frames);
      setReplayFrames?.(frames);
      setReplayTrace?.(trace);
      setReplayChainPaused?.(chainPaused);
    };

    if (immediate) {
      rebuild();
      return;
    }

    if (debounceRef.current != null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(rebuild, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current != null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [
    baseFrames,
    workflowNodes,
    stableEdges,
    runStates,
    chainPaused,
    immediate,
    setReplayFrames,
    setReplayTrace,
    setReplayChainPaused,
  ]);

  useEffect(
    () => () => {
      setReplayFrames?.([]);
      setReplayTrace?.('');
      setReplayChainPaused?.(false);
    },
    [setReplayFrames, setReplayTrace, setReplayChainPaused],
  );

  // New input frames (another problem or sample) wait out the debounce; until
  // they are rebuilt, show them rather than the previous input's result.
  return builtFromRef.current === baseFrames ? transformed : baseFrames;
}
