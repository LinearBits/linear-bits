import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { canonicalChannelKind } from '@/lib/canvas/consoleChannels';

function channelContentScore(node: PanelFlowNode): number {
  const sub = node.data?.subDoc as { rev?: number; payload?: unknown } | undefined;
  const rev = typeof sub?.rev === 'number' ? sub.rev : 0;
  const hasPayload = sub?.payload != null ? 1 : 0;
  return rev * 2 + hasPayload;
}

/**
 * Collapse duplicate interview channels (same canonical kind, different ids).
 * Keeps the richest sub-doc when present so a Yjs union from an old unique-id
 * seed does not leave three empty Boards stacked above the one with strokes.
 * Non-channel nodes pass through untouched; channel winners keep the first
 * occurrence's place in the list so merge order stays stable.
 */
export function dedupeConsoleChannelNodes(nodes: PanelFlowNode[]): PanelFlowNode[] {
  const bestByKind = new Map<string, PanelFlowNode>();
  for (const node of nodes) {
    const kind = canonicalChannelKind(node.data?.kind);
    if (!kind) continue;
    const prev = bestByKind.get(kind);
    if (!prev) {
      bestByKind.set(kind, node);
      continue;
    }
    const preferNew =
      channelContentScore(node) > channelContentScore(prev) ||
      (channelContentScore(node) === channelContentScore(prev) && node.id === kind);
    if (preferNew) bestByKind.set(kind, node);
  }

  const emitted = new Set<string>();
  const out: PanelFlowNode[] = [];
  for (const node of nodes) {
    const kind = canonicalChannelKind(node.data?.kind);
    if (!kind) {
      out.push(node);
      continue;
    }
    if (emitted.has(kind)) continue;
    out.push(bestByKind.get(kind)!);
    emitted.add(kind);
  }
  return out;
}
