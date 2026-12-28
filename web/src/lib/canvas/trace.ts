import type { Edge, Node } from '@xyflow/react';
import type { Frame } from '@linear-anim/runtime/core/types';
import type { PanelRunState } from './panelFlowTypes';
import { applyEffect, effectTraceSnippet } from '@linear-anim/runtime';
import { findConnectedComponents } from './connectedComponents';
import { MAX_EFFECT_FRAMES } from '@linear-anim/runtime/core/recordFrames';

export { MAX_EFFECT_FRAMES };

interface EffectNodeData extends Record<string, unknown> {
  effectId: string;
  effectData?: Record<string, unknown>;
  runState?: PanelRunState;
  title?: string;
}

export type WorkflowNode = Node & { type?: string };

/**
 * Guard effect output: empty → fall back to input; oversized → clamp.
 * Prevents `total=0` / unbounded arrays from reaching the player.
 */
export function sanitizeEffectFrames(result: Frame[], fallback: Frame[]): Frame[] {
  if (!Array.isArray(result) || result.length === 0) return fallback;
  if (result.length > MAX_EFFECT_FRAMES) return result.slice(0, MAX_EFFECT_FRAMES);
  return result;
}

/** Topological walk from sources through nodes in a component. */
export function effectChainOrder(
  nodeIds: ReadonlySet<string>,
  edges: readonly Edge[],
  isEffect: (id: string) => boolean,
): string[] {
  const inComponent = (id: string) => nodeIds.has(id);
  const subgraphEdges = edges.filter(
    (e) => inComponent(e.source.trim()) && inComponent(e.target.trim()),
  );
  const inCount = new Map<string, number>();
  for (const id of nodeIds) inCount.set(id, 0);
  // All successors per source (not just the first) so a branching graph keeps every edge.
  const successors = new Map<string, string[]>();
  for (const e of subgraphEdges) {
    const source = e.source.trim();
    const target = e.target.trim();
    if (!source || !target) continue;
    inCount.set(target, (inCount.get(target) ?? 0) + 1);
    const list = successors.get(source);
    if (list) list.push(target);
    else successors.set(source, [target]);
  }
  // Kahn's topological sort; the queue is seeded and grown in nodeIds order so ties are
  // resolved deterministically (matching the original head-walk ordering).
  const remaining = new Map(inCount);
  const queue = [...nodeIds].filter((id) => (remaining.get(id) ?? 0) === 0);
  const ordered: string[] = [];
  const visited = new Set<string>();
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    ordered.push(cur);
    for (const target of successors.get(cur) ?? []) {
      const left = (remaining.get(target) ?? 0) - 1;
      remaining.set(target, left);
      if (left === 0) queue.push(target);
    }
  }
  // Any node left unvisited (part of a cycle) is appended in nodeIds order.
  for (const id of nodeIds) {
    if (!visited.has(id)) ordered.push(id);
  }
  return ordered.filter((id) => isEffect(id));
}

function isEffectFlowNode(node: WorkflowNode): node is Node<EffectNodeData, 'effect'> {
  return node.type === 'effect';
}

/** Apply wired effect chain to base frames. Skips paused/stopped chains. */
export function transformFramesForGraph(
  baseFrames: Frame[],
  nodes: readonly WorkflowNode[],
  edges: readonly Edge[],
  chainRunStates?: ReadonlyMap<string, PanelRunState>,
): Frame[] {
  if (baseFrames.length === 0) return baseFrames;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const ids = nodes.map((n) => n.id);
  const components = findConnectedComponents(ids, edges);

  const lanes: Frame[][] = [];

  for (const comp of components) {
    const compSet = new Set(comp);
    const runState = comp.find((id) => chainRunStates?.get(id) === 'stopped')
      ? 'stopped'
      : comp.find((id) => chainRunStates?.get(id) === 'paused')
        ? 'paused'
        : 'running';
    if (runState === 'stopped') continue;

    const order = effectChainOrder(compSet, edges, (id) => {
      const n = nodeMap.get(id);
      return !!n && isEffectFlowNode(n);
    });
    if (order.length === 0) continue;

    let lane = baseFrames;
    for (const nodeId of order) {
      const node = nodeMap.get(nodeId);
      if (!node || !isEffectFlowNode(node)) continue;
      const effectId = node.data.effectId.trim();
      if (!effectId) continue;
      const next = applyEffect(effectId, lane, node.data.effectData ?? {});
      lane = sanitizeEffectFrames(next, lane);
    }
    lanes.push(sanitizeEffectFrames(lane, baseFrames));
  }

  if (lanes.length === 0) return baseFrames;
  if (lanes.length === 1) return sanitizeEffectFrames(lanes[0] ?? baseFrames, baseFrames);
  return sanitizeEffectFrames(stackFrames(lanes), baseFrames);
}

/** Parallel stack() — interleave multiple frame lanes (Strudel multi-source). */
export function stackFrames(lanes: readonly (readonly Frame[])[]): Frame[] {
  const max = Math.max(0, ...lanes.map((l) => l.length));
  const out: Frame[] = [];
  for (let i = 0; i < max; i++) {
    for (const lane of lanes) {
      const frame = lane[i];
      if (frame) out.push(frame);
    }
  }
  return out.length ? out : lanes.flat();
}

/** Human-readable trace string for all frames (Strudel PatternPanel analogue). */
export function generateTrace(
  frames: readonly Frame[],
  nodes: readonly WorkflowNode[] = [],
  edges: readonly Edge[] = [],
  options?: Readonly<{ chainPaused?: boolean }>,
): string {
  const lines: string[] = [];

  if (nodes.length > 0 && edges.length > 0) {
    const effectNodes = nodes.filter(isEffectFlowNode);
    if (effectNodes.length > 0) {
      lines.push('// effect chain');
      for (const n of effectNodes) {
        const id = n.data.effectId;
        if (id) lines.push(`// ${effectTraceSnippet(id, n.data.effectData)}`);
      }
    }
  }

  frames.forEach((f, i) => {
    const prefix = f.move.tone === 'good' ? '✓' : f.move.tone === 'bad' ? '✗' : '·';
    lines.push(`${String(i + 1).padStart(3, ' ')} ${prefix} [${f.move.type}] ${f.move.caption}`);
    if (f.move.note) lines.push(`      note: ${f.move.note}`);
  });

  const body = lines.join('\n');
  return options?.chainPaused ? annotateInactiveChains(body, true) : body;
}

/** Trace snippet for a single panel at the current frame index. */
export function traceOutputForPanel(
  panelKind: string,
  frames: readonly Frame[],
  frameIndex: number,
): string {
  const index =
    frames.length > 0 && Number.isFinite(frameIndex)
      ? Math.max(0, Math.min(Math.round(frameIndex), frames.length - 1))
      : 0;
  const f = frames[index];
  const kind = panelKind.trim() || 'panel';
  if (!f) return `${kind}: (no frame)`;
  return [
    `${kind} @ step ${index + 1}/${frames.length}`,
    `type: ${f.move.type}`,
    f.move.note ? `note: ${f.move.note}` : null,
    `caption: ${f.move.caption}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Comment-out inactive chains (Strudel // $: pattern). */
function annotateInactiveChains(trace: string, paused: boolean): string {
  if (!paused) return trace;
  return trace
    .split('\n')
    .map((line) => (line.startsWith('//') ? line : `// $: ${line}`))
    .join('\n');
}
