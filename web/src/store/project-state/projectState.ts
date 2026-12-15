import { compressToBase64, decompressFromBase64 } from 'lz-string';
import type { Edge, Node } from '@xyflow/react';
import type { CanvasMode } from '@/core';
import {
  normalizeShareState,
  stripUnsignedCapabilities,
  type ShareState,
} from '@/store/navigation/shareState';
import { getPanelConfig } from '@/core/panelRegistry';
import { resolvePanelKind } from '@/core/panelAliases';
import { isKnownEffectId } from '@/effects/registry';
import { isRecord } from '@/lib/utils/isRecord';
import { trimToNull } from '@/lib/utils/trimToNull';

export interface ProjectState {
  version: 1;
  share: ShareState;
  nodes: Node[];
  edges: Edge[];
  removedPanels?: string[];
  removedEdges?: string[];
  speed?: number;
}

function isShareState(value: unknown): value is ShareState {
  return isRecord(value);
}

function isProjectState(value: unknown): value is ProjectState {
  if (!isRecord(value)) return false;
  const candidate = value as Partial<ProjectState>;
  return (
    candidate.version === 1 &&
    isShareState(candidate.share) &&
    Array.isArray(candidate.nodes) &&
    Array.isArray(candidate.edges)
  );
}

function normalizeStringId(value: unknown): string | null {
  return trimToNull(value);
}

function compactStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of value) {
    const id = normalizeStringId(entry);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids.length ? ids : undefined;
}

function normalizeSpeed(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function normalizeNode(node: Node): Node | null {
  const id = normalizeStringId(node.id);
  if (!id) return null;
  return { ...node, id };
}

function normalizeNodes(nodes: Node[]): Node[] {
  const seen = new Set<string>();
  const next: Node[] = [];
  // One null or primitive entry in a shared/imported file used to throw inside
  // the filters and reject the whole project; drop just that entry instead.
  for (const node of sanitizeLoadedNodes(nodes.filter(isRecord) as unknown as Node[])) {
    const normalized = normalizeNode(node);
    if (!normalized || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    next.push(normalized);
  }
  return next;
}

function normalizeEdges(edges: Edge[], nodes: Node[]): Edge[] {
  const nodeIds = new Set(nodes.map((node) => node.id));
  const seen = new Set<string>();
  const next: Edge[] = [];
  for (const edge of edges) {
    if (!isRecord(edge)) continue;
    const id = normalizeStringId(edge.id);
    const source = normalizeStringId(edge.source);
    const target = normalizeStringId(edge.target);
    if (!id || !source || !target || seen.has(id)) continue;
    if (!nodeIds.has(source) || !nodeIds.has(target)) continue;
    seen.add(id);
    next.push({ ...edge, id, source, target });
  }
  return next;
}

const MAX_PROJECT_STATE_ENCODED = 200_000;
const MAX_PROJECT_STATE_JSON = 500_000;

function normalizeProjectShare(value: unknown): ShareState | null {
  if (!isRecord(value)) return null;
  return normalizeShareState(stripUnsignedCapabilities(value as ShareState));
}

function normalizeProjectState(value: unknown): ProjectState | null {
  if (!isProjectState(value) || !isRecord(value.share)) return null;
  const share = normalizeProjectShare(value.share);
  if (!share) return null;
  const nodes = normalizeNodes(value.nodes);
  const removedPanels = compactStringList(value.removedPanels);
  const removedEdges = compactStringList(value.removedEdges);
  const speed = normalizeSpeed(value.speed);
  return {
    version: 1,
    share,
    nodes,
    edges: normalizeEdges(value.edges, nodes),
    ...(removedPanels ? { removedPanels } : {}),
    ...(removedEdges ? { removedEdges } : {}),
    ...(speed ? { speed } : {}),
  };
}

export function encodeProjectState(state: ProjectState): string {
  return compressToBase64(JSON.stringify(state));
}

export function decodeProjectState(encoded: string): ProjectState | null {
  if (typeof encoded !== 'string' || encoded.length > MAX_PROJECT_STATE_ENCODED) return null;
  try {
    const json = decompressFromBase64(encoded);
    if (!json || json.length > MAX_PROJECT_STATE_JSON) return null;
    const parsed = JSON.parse(json);
    return normalizeProjectState(parsed);
  } catch {
    return null;
  }
}

/** Drop unknown panel kinds / effect types for forward-compatible loads. */
export function filterKnownNodes(nodes: Node[]): Node[] {
  return nodes.filter((n) => {
    if (n.type === 'effect') {
      const effectId = (n.data as { effectId?: string })?.effectId;
      return typeof effectId === 'string' && isKnownEffectId(effectId);
    }
    if (n.type === 'panel') {
      const kind = (n.data as { kind?: string })?.kind;
      if (typeof kind !== 'string') return false;
      const resolved = resolvePanelKind(kind) || kind;
      return (
        getPanelConfig(resolved) != null || resolved.startsWith('cases') || resolved === 'simulate'
      );
    }
    return false;
  });
}

/** Safe defaults on import — no autoplay, panels paused. */
export function sanitizeLoadedNodes(nodes: Node[]): Node[] {
  return filterKnownNodes(nodes).map((n) => ({
    ...n,
    data: {
      ...n.data,
      runState: 'paused',
    },
  }));
}

export function getProjectShareUrl(state: ProjectState): string {
  if (typeof location === 'undefined') return '';
  const url = new URL(location.href);
  url.searchParams.set('state', encodeProjectState(state));
  return url.toString();
}

export function loadProjectFromUrl(): ProjectState | null {
  if (typeof location === 'undefined') return null;
  const param = new URLSearchParams(location.search).get('state');
  return param ? decodeProjectState(param) : null;
}

export function projectStateToJson(state: ProjectState): string {
  return JSON.stringify(state, null, 2);
}

export function projectStateFromJson(json: string): ProjectState | null {
  if (typeof json !== 'string' || json.length > MAX_PROJECT_STATE_JSON) return null;
  try {
    const parsed = JSON.parse(json);
    return normalizeProjectState(parsed);
  } catch {
    return null;
  }
}

export function downloadProjectState(
  state: ProjectState,
  filename = 'linear-pad-project.json',
): void {
  const blob = new Blob([projectStateToJson(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  try {
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
  } finally {
    a.remove();
    // Revoking in the same task can cancel the download before the browser
    // has read the blob (Firefox, older Safari); let the click dispatch first.
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function buildMinimalProjectState(
  share: ShareState,
  _mode: CanvasMode,
  nodes: Node[],
  edges: Edge[],
  extras?: Partial<Pick<ProjectState, 'removedPanels' | 'removedEdges' | 'speed'>>,
): ProjectState {
  const removedPanels = compactStringList(extras?.removedPanels);
  const removedEdges = compactStringList(extras?.removedEdges);
  const speed = normalizeSpeed(extras?.speed);
  return {
    version: 1,
    share: normalizeShareState(stripUnsignedCapabilities(share)),
    nodes,
    edges,
    ...(removedPanels ? { removedPanels } : {}),
    ...(removedEdges ? { removedEdges } : {}),
    ...(speed ? { speed } : {}),
  };
}
