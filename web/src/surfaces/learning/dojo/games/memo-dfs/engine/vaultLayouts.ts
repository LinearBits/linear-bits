import type { VaultLevel, VaultNode } from './vaultTypes';

function ring(index: number, total: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(total, 1);
  return { x: 0.5 + 0.42 * Math.cos(angle), y: 0.5 + 0.42 * Math.sin(angle) };
}

export function ringNodes(labels: string[]): VaultNode[] {
  return labels.map((label, index) => ({ label, ...ring(index, labels.length) }));
}

export function gridNodes(values: number[][]): VaultNode[] {
  const rows = values.length;
  const cols = values[0]!.length;
  const nodes: VaultNode[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      nodes.push({
        label: String(values[r]![c]),
        x: cols === 1 ? 0.5 : c / (cols - 1),
        y: rows === 1 ? 0.5 : r / (rows - 1),
      });
    }
  }
  return nodes;
}

/** Strictly-larger four-neighbours, up / left / right / down. */
export function gridEdges(values: number[][]): number[][] {
  const rows = values.length;
  const cols = values[0]!.length;
  const edges: number[][] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const here = values[r]![c]!;
      const list: number[] = [];
      for (const [dr, dc] of [
        [-1, 0],
        [0, -1],
        [0, 1],
        [1, 0],
      ] as const) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (values[nr]![nc]! > here) list.push(nr * cols + nc);
      }
      edges.push(list);
    }
  }
  return edges;
}

/**
 * The (i, j) lattice a regex matcher searches: from state (i, j) the recursion
 * asks whether s[i:] matches p[j:]. A star tries skipping the pair first, then
 * consuming one character while staying on the star, as btIsMatch does.
 */
export function regexLattice(s: string, p: string): Pick<VaultLevel, 'nodes' | 'edges' | 'roots'> {
  const ids = new Map<string, number>();
  const nodes: VaultNode[] = [];
  const edges: number[][] = [];
  const id = (i: number, j: number): number => {
    const key = `${i},${j}`;
    const hit = ids.get(key);
    if (hit !== undefined) return hit;
    const index = nodes.length;
    ids.set(key, index);
    nodes.push({
      label: `${i},${j}`,
      sub: `${s.slice(i) || 'ε'} ~ ${p.slice(j) || 'ε'}`,
      x: p.length === 0 ? 0.5 : j / p.length,
      y: s.length === 0 ? 0.5 : i / s.length,
      accept: i === s.length && j === p.length,
    });
    edges.push([]);
    return index;
  };
  const build = (i: number, j: number): number => {
    const me = id(i, j);
    if (edges[me]!.length > 0 || ids.size > 64) return me;
    if (j >= p.length) return me;
    const first = i < s.length && (p[j] === '.' || p[j] === s[i]);
    const list: number[] = [];
    if (p[j + 1] === '*') {
      list.push(build(i, j + 2));
      if (first) list.push(build(i + 1, j));
    } else if (first) {
      list.push(build(i + 1, j + 1));
    }
    edges[me] = list;
    return me;
  };
  const root = build(0, 0);
  return { nodes, edges, roots: [root] };
}

/**
 * The (i, j, diff) states of the two-encodings check: a digit run on either
 * side opens every prefix value as a branch, and letters are reconciled against
 * the pending difference one at a time. diff > 0 means the second string is
 * ahead by that many undecided characters.
 */
export function runLengthLattice(
  s1: string,
  s2: string,
): Pick<VaultLevel, 'nodes' | 'edges' | 'roots'> {
  const ids = new Map<string, number>();
  const nodes: VaultNode[] = [];
  const edges: number[][] = [];
  const isDigit = (ch: string | undefined): boolean => ch !== undefined && ch >= '0' && ch <= '9';
  const id = (i: number, j: number, diff: number): number => {
    const key = `${i},${j},${diff}`;
    const hit = ids.get(key);
    if (hit !== undefined) return hit;
    const index = nodes.length;
    ids.set(key, index);
    nodes.push({
      label: `${i},${j},${diff > 0 ? '+' : ''}${diff}`,
      sub: `${s1.slice(i) || 'ε'} ~ ${s2.slice(j) || 'ε'}`,
      x: 0,
      y: 0,
      accept: i === s1.length && j === s2.length && diff === 0,
    });
    edges.push([]);
    return index;
  };
  const build = (i: number, j: number, diff: number): number => {
    const me = id(i, j, diff);
    if (edges[me]!.length > 0 || ids.size > 64) return me;
    const list: number[] = [];
    if (i < s1.length && isDigit(s1[i])) {
      let value = 0;
      for (let k = i; k < s1.length && isDigit(s1[k]); k += 1) {
        value = value * 10 + Number(s1[k]);
        list.push(build(k + 1, j, diff - value));
      }
    } else if (j < s2.length && isDigit(s2[j])) {
      let value = 0;
      for (let k = j; k < s2.length && isDigit(s2[k]); k += 1) {
        value = value * 10 + Number(s2[k]);
        list.push(build(i, k + 1, diff + value));
      }
    } else if (diff === 0) {
      if (i < s1.length && j < s2.length && s1[i] === s2[j]) list.push(build(i + 1, j + 1, 0));
    } else if (diff > 0) {
      if (i < s1.length) list.push(build(i + 1, j, diff - 1));
    } else if (j < s2.length) {
      list.push(build(i, j + 1, diff + 1));
    }
    edges[me] = list;
    return me;
  };
  const root = build(0, 0, 0);
  // Layered by how much input is consumed, spread within the layer by discovery.
  const layers = new Map<number, number[]>();
  nodes.forEach((node, index) => {
    const [i, j] = node.label.split(',').map(Number) as [number, number];
    const depth = i + j;
    layers.set(depth, [...(layers.get(depth) ?? []), index]);
  });
  const depths = [...layers.keys()].sort((a, b) => a - b);
  depths.forEach((depth, column) => {
    const members = layers.get(depth)!;
    members.forEach((index, row) => {
      nodes[index]!.x = depths.length === 1 ? 0.5 : column / (depths.length - 1);
      nodes[index]!.y = members.length === 1 ? 0.5 : row / (members.length - 1);
    });
  });
  return { nodes, edges, roots: [root] };
}

/** Undirected edges become one out-edge each way, neighbours in id order. */
export function undirectedEdges(
  count: number,
  pairs: readonly (readonly [number, number])[],
): number[][] {
  const lists: number[][] = Array.from({ length: count }, () => []);
  for (const [a, b] of pairs) {
    lists[a]!.push(b);
    lists[b]!.push(a);
  }
  for (const list of lists) list.sort((x, y) => x - y);
  return lists;
}
