/**
 * The node and edge arrays this client took from the room (the shared document,
 * or the host's envelope on the relay fallback), so the canvas history can tell
 * a peer's change from a local edit. Kept apart from the sync hook so the
 * history reads it without pulling in Yjs.
 */
const remoteGraphs = new WeakSet<object>();

export function markRemoteCanvasGraph(...graphs: readonly object[]): void {
  for (const graph of graphs) remoteGraphs.add(graph);
}

export function isRemoteCanvasGraph(graph: object): boolean {
  return remoteGraphs.has(graph);
}
