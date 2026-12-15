/** A node's slot on the board: `depth` is its column, `row` may sit between two rows. */
interface PlacedTreeNode {
  index: number;
  depth: number;
  row: number;
}

interface PrefixTreeLayout {
  /** Children before their parent, the order both boards draw in. */
  placed: PlacedTreeNode[];
  /** Placed nodes by index, for drawing each edge back to its parent. */
  byIndex: Map<number, PlacedTreeNode>;
  rows: number;
  depth: number;
}

/**
 * Lay a prefix tree rooted at node 0 out left to right: depth is the column,
 * each leaf takes the next row, and a parent sits midway between its first and
 * last child. The word-search dictionary lists children alphabetically; the
 * trie game keeps them in the order they were inserted.
 */
export function layoutPrefixTree(
  nodes: readonly { children: Readonly<Record<string, number>> }[],
  childOrder: 'alphabetical' | 'insertion',
): PrefixTreeLayout {
  const placed: PlacedTreeNode[] = [];
  const byIndex = new Map<number, PlacedTreeNode>();
  let row = 0;
  let maxDepth = 0;

  const walk = (index: number, depth: number): number => {
    if (depth > maxDepth) maxDepth = depth;
    const { children } = nodes[index]!;
    const letters = Object.keys(children);
    if (childOrder === 'alphabetical') letters.sort();
    if (!letters.length) {
      const node: PlacedTreeNode = { index, depth, row };
      placed.push(node);
      byIndex.set(index, node);
      return row++;
    }
    let firstRow = 0;
    let lastRow = 0;
    const len = letters.length;
    for (let i = 0; i < len; i++) {
      const childRow = walk(children[letters[i]!]!, depth + 1);
      if (i === 0) firstRow = childRow;
      if (i === len - 1) lastRow = childRow;
    }
    const mid = (firstRow + lastRow) / 2;
    const node: PlacedTreeNode = { index, depth, row: mid };
    placed.push(node);
    byIndex.set(index, node);
    return mid;
  };

  walk(0, 0);

  return {
    placed,
    byIndex,
    rows: Math.max(row, 1),
    depth: maxDepth,
  };
}
