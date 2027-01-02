/**
 * Shared node-positioning helpers for graph visualizers and simulators.
 *
 * These lay out on a 352×286 canvas by default — larger than GraphBoard's own
 * 300×220 default, which is why the board grows its viewBox to the positions it
 * is handed rather than trusting the two numbers to stay in step. Pass smaller
 * w/h for compact boards.
 */

/** Place n nodes evenly on a circle. */
export function circleLayout(n: number, w = 352, h = 286, pad = 44): [number, number][] {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) / 2 - pad;
  if (n <= 1) return [[cx, cy]];
  return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [Math.round(cx + r * Math.cos(angle)), Math.round(cy + r * Math.sin(angle))] as [
      number,
      number,
    ];
  });
}

/** Explicit layered layout: `layers` is an array of node-id arrays, left→right. */
export function layeredLayout(
  layers: number[][],
  n: number,
  w = 352,
  h = 286,
  pad = 44,
): [number, number][] {
  const pos: [number, number][] = Array.from({ length: n }, () => [w / 2, h / 2]);
  const cols = layers.length;
  layers.forEach((layer, ci) => {
    const x = cols > 1 ? Math.round(pad + (ci * (w - 2 * pad)) / (cols - 1)) : Math.round(w / 2);
    layer.forEach((node, ri) => {
      const y =
        layer.length > 1
          ? Math.round(pad + (ri * (h - 2 * pad)) / (layer.length - 1))
          : Math.round(h / 2);
      pos[node] = [x, y];
    });
  });
  return pos;
}

/** Layout nodes in a regular 2D grid (r * cols + c). */
export function gridLayout(
  rows: number,
  cols: number,
  w = 352,
  h = 286,
  pad = 44,
): [number, number][] {
  const count = rows * cols;
  const pos: [number, number][] = Array.from({ length: count }, () => [w / 2, h / 2]);
  for (let r = 0; r < rows; r++) {
    const y = rows > 1 ? Math.round(pad + (r * (h - 2 * pad)) / (rows - 1)) : Math.round(h / 2);
    for (let c = 0; c < cols; c++) {
      const x = cols > 1 ? Math.round(pad + (c * (w - 2 * pad)) / (cols - 1)) : Math.round(w / 2);
      pos[r * cols + c] = [x, y];
    }
  }
  return pos;
}

export interface ForceLayoutOptions {
  w?: number;
  h?: number;
  pad?: number;
  iterations?: number;
  k?: number;
}

/**
 * Deterministic force-directed relaxation layout (Fruchterman–Reingold).
 * Produces organic, non-overlapping placements for arbitrary graphs.
 * Edges are springs without direction: `u→v`, `v→u` or both pull u and v
 * together once. Self-loops and indices outside 0..n-1 are ignored.
 */
export function forceDirectedLayout(
  adj: number[][],
  options: ForceLayoutOptions = {},
): [number, number][] {
  const n = adj.length;
  if (n === 0) return [];
  const w = options.w ?? 352;
  const h = options.h ?? 286;
  const pad = options.pad ?? 44;
  const iterations = options.iterations ?? 60;

  if (n === 1) return [[Math.round(w / 2), Math.round(h / 2)]];

  const springs: [number, number][] = [];
  const seen = new Set<number>();
  for (let u = 0; u < n; u++) {
    for (const v of adj[u] ?? []) {
      if (v === u || !Number.isInteger(v) || v < 0 || v >= n) continue;
      const key = Math.min(u, v) * n + Math.max(u, v);
      if (seen.has(key)) continue;
      seen.add(key);
      springs.push([u, v]);
    }
  }

  // Start with circle positions
  const pos = circleLayout(n, w, h, pad);
  const area = Math.max(1, w - 2 * pad) * Math.max(1, h - 2 * pad);
  const rawK = options.k ?? Math.sqrt(area / n);
  const k = Number.isFinite(rawK) && rawK > 0 ? Math.max(1e-3, rawK) : Math.max(1e-3, Math.sqrt(area / n));

  let temp = w / 10;
  const dt = temp / iterations;

  const dispX = new Float64Array(n);
  const dispY = new Float64Array(n);

  for (let it = 0; it < iterations; it++) {
    dispX.fill(0);
    dispY.fill(0);

    // Repulsive forces between every pair of nodes
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[i]![0] - pos[j]![0];
        const dy = pos[i]![1] - pos[j]![1];
        const dist = Math.hypot(dx, dy) || 1;
        const repForce = (k * k) / dist;
        const fx = (dx / dist) * repForce;
        const fy = (dy / dist) * repForce;

        dispX[i] = dispX[i]! + fx;
        dispY[i] = dispY[i]! + fy;
        dispX[j] = dispX[j]! - fx;
        dispY[j] = dispY[j]! - fy;
      }
    }

    // Attractive spring forces along edges
    for (const [u, v] of springs) {
      const dx = pos[u]![0] - pos[v]![0];
      const dy = pos[u]![1] - pos[v]![1];
      const dist = Math.hypot(dx, dy) || 1;
      const attrForce = (dist * dist) / k;
      const fx = (dx / dist) * attrForce;
      const fy = (dy / dist) * attrForce;

      dispX[u] = dispX[u]! - fx;
      dispY[u] = dispY[u]! - fy;
      dispX[v] = dispX[v]! + fx;
      dispY[v] = dispY[v]! + fy;
    }

    // Limit displacement by temperature and constrain within bounds
    for (let i = 0; i < n; i++) {
      const dLen = Math.hypot(dispX[i]!, dispY[i]!) || 1;
      const step = Math.min(dLen, temp);
      pos[i]![0] = Math.min(
        w - pad,
        Math.max(pad, Math.round(pos[i]![0] + (dispX[i]! / dLen) * step)),
      );
      pos[i]![1] = Math.min(
        h - pad,
        Math.max(pad, Math.round(pos[i]![1] + (dispY[i]! / dLen) * step)),
      );
    }

    temp -= dt;
  }

  return pos;
}

/**
 * Automatic hierarchical layer assignment and positioning for directed graphs:
 * each node sits one layer right of its furthest predecessor (longest path from
 * a root), left→right.
 *
 * Cycles are broken the same way every time. A depth-first search starts at each
 * root (no incoming edge from another node) in index order, then at every node
 * not yet reached in index order, and follows each node's edges in list order;
 * an edge back to a node still on the current search path (a back edge, which
 * includes a self-loop) is ignored for layering. A DAG has no back edges, so its
 * layout is unaffected. Indices outside 0..n-1 are ignored.
 */
export function hierarchicalDagLayout(
  adj: number[][],
  w = 352,
  h = 286,
  pad = 44,
): [number, number][] {
  const n = adj.length;
  if (n === 0) return [];
  if (n === 1) return [[Math.round(w / 2), Math.round(h / 2)]];

  const targets = Array.from({ length: n }, (_, u) =>
    (adj[u] ?? []).filter((v) => Number.isInteger(v) && v >= 0 && v < n),
  );
  const isRoot = new Array<boolean>(n).fill(true);
  for (let u = 0; u < n; u++) {
    for (const v of targets[u]!) if (v !== u) isRoot[v] = false;
  }

  // Keep every edge but the back edges. 0 = unvisited, 1 = on the path, 2 = done.
  const state = new Uint8Array(n);
  const forward: number[][] = Array.from({ length: n }, () => []);
  const search = (start: number) => {
    if (state[start] !== 0) return;
    state[start] = 1;
    const stack: [node: number, next: number][] = [[start, 0]];
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const [u, next] = top;
      const out = targets[u]!;
      if (next === out.length) {
        state[u] = 2;
        stack.pop();
        continue;
      }
      top[1] = next + 1;
      const v = out[next]!;
      if (state[v] === 1) continue;
      forward[u]!.push(v);
      if (state[v] === 0) {
        state[v] = 1;
        stack.push([v, 0]);
      }
    }
  };
  for (let i = 0; i < n; i++) if (isRoot[i]) search(i);
  for (let i = 0; i < n; i++) search(i);

  // Assign layers via longest path from roots, in topological order (Kahn)
  const inDegree = new Array<number>(n).fill(0);
  for (const out of forward) {
    for (const v of out) inDegree[v] = inDegree[v]! + 1;
  }
  const layer = new Array<number>(n).fill(0);
  const queue: number[] = [];
  for (let i = 0; i < n; i++) {
    if (inDegree[i] === 0) queue.push(i);
  }

  while (queue.length > 0) {
    const u = queue.shift()!;
    for (const v of forward[u]!) {
      if (layer[u]! + 1 > layer[v]!) {
        layer[v] = layer[u]! + 1;
      }
      inDegree[v] = inDegree[v]! - 1;
      if (inDegree[v] === 0) queue.push(v);
    }
  }

  const maxLayer = Math.max(...layer);
  const layerBuckets: number[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (let i = 0; i < n; i++) {
    layerBuckets[layer[i]!]!.push(i);
  }

  return layeredLayout(layerBuckets, n, w, h, pad);
}
