import type { Edge } from '@xyflow/react';

function normalizeId(id: string): string {
  return id.trim();
}

/** Undirected DFS — each component is a set of connected node ids. */
export function findConnectedComponents(
  nodeIds: readonly string[],
  edges: readonly Edge[],
): string[][] {
  const visited = new Set<string>();
  const components: string[][] = [];
  const idSet = new Set<string>();
  for (const raw of nodeIds) {
    const id = raw.trim();
    if (id) idSet.add(id);
  }
  const ids = Array.from(idSet);
  const adj = new Map<string, string[]>();
  for (const id of ids) adj.set(id, []);
  for (const edge of edges) {
    const source = normalizeId(edge.source);
    const target = normalizeId(edge.target);
    if (!source || !target || !idSet.has(source) || !idSet.has(target)) continue;
    adj.get(source)?.push(target);
    adj.get(target)?.push(source);
  }

  for (const id of ids) {
    if (visited.has(id)) continue;
    const component: string[] = [];
    dfs(id, visited, component, adj);
    if (component.length > 0) components.push(component);
  }

  return components;
}

function dfs(
  nodeId: string,
  visited: Set<string>,
  component: string[],
  adj: Map<string, string[]>,
): void {
  visited.add(nodeId);
  component.push(nodeId);

  for (const next of adj.get(nodeId) ?? [])
    if (!visited.has(next)) dfs(next, visited, component, adj);
}
