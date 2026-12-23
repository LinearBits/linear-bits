import type { BlockNode } from '@linearbits/shared/blocks/types';

export type FlatBlockEntry = {
  node: BlockNode;
  depth: number;
  /** Position among the block's siblings, and how many siblings there are. */
  index: number;
  siblingCount: number;
};

function updateBlockData(
  root: BlockNode[],
  blockId: string,
  patch: Record<string, unknown>,
  replace: boolean,
): BlockNode[] {
  return root.map((node) => {
    if (node.id === blockId) {
      return { ...node, data: replace ? patch : { ...node.data, ...patch } };
    }
    if (node.children?.length) {
      return { ...node, children: updateBlockData(node.children, blockId, patch, replace) };
    }
    return node;
  });
}

/** Depth-first outline order, with each block's sibling position read on the same walk. */
export function flattenBlockTree(root: BlockNode[]): FlatBlockEntry[] {
  const out: FlatBlockEntry[] = [];
  const visit = (nodes: BlockNode[], depth: number) => {
    nodes.forEach((node, index) => {
      out.push({ node, depth, index, siblingCount: nodes.length });
      if (node.children?.length) visit(node.children, depth + 1);
    });
  };
  visit(root, 0);
  return out;
}

export function findBlockInRoot(root: BlockNode[], blockId: string): BlockNode | null {
  for (const node of root) {
    if (node.id === blockId) return node;
    if (node.children?.length) {
      const found = findBlockInRoot(node.children, blockId);
      if (found) return found;
    }
  }
  return null;
}

export function addChildBlock(
  root: BlockNode[],
  containerId: string,
  child: BlockNode,
): BlockNode[] {
  return root.map((node) => {
    if (node.id === containerId) {
      return { ...node, children: [...(node.children ?? []), child] };
    }
    if (node.children?.length) {
      return { ...node, children: addChildBlock(node.children, containerId, child) };
    }
    return node;
  });
}

/**
 * Splice `node` in directly after `afterId`, at whatever depth `afterId` lives.
 * Returns `root` untouched when `afterId` is absent, so callers decide the
 * fallback (append at the end) rather than silently losing the block.
 */
export function insertAfterBlock(root: BlockNode[], afterId: string, node: BlockNode): BlockNode[] {
  const idx = root.findIndex((n) => n.id === afterId);
  if (idx >= 0) {
    const copy = [...root];
    copy.splice(idx + 1, 0, node);
    return copy;
  }
  return root.map((n) =>
    n.children?.length ? { ...n, children: insertAfterBlock(n.children, afterId, node) } : n,
  );
}

export function patchBlockInRoot(
  root: BlockNode[],
  blockId: string,
  patch: Record<string, unknown>,
  replace = false,
): BlockNode[] {
  return updateBlockData(root, blockId, patch, replace);
}

export function removeBlockFromRoot(root: BlockNode[], blockId: string): BlockNode[] {
  return root
    .filter((n) => n.id !== blockId)
    .map((n) =>
      n.children?.length ? { ...n, children: removeBlockFromRoot(n.children, blockId) } : n,
    );
}

export function moveBlockInRoot(
  root: BlockNode[],
  blockId: string,
  direction: -1 | 1,
): BlockNode[] {
  const idx = root.findIndex((n) => n.id === blockId);
  if (idx >= 0) {
    const next = idx + direction;
    if (next < 0 || next >= root.length) return root;
    const copy = [...root];
    const [item] = copy.splice(idx, 1);
    copy.splice(next, 0, item!);
    return copy;
  }
  return root.map((n) =>
    n.children?.length ? { ...n, children: moveBlockInRoot(n.children, blockId, direction) } : n,
  );
}
