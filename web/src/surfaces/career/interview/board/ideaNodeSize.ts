type NodeSize = { width: number; height: number };

/**
 * A card's stored size over its kind's default `base`. A leaf, so a lazily
 * loaded card body can size itself without importing the kind registry that
 * loads it.
 */
export function storedSizeOver(
  base: NodeSize,
  note: {
    width?: number | null | undefined;
    height?: number | null | undefined;
  },
): NodeSize {
  return { width: note.width ?? base.width, height: note.height ?? base.height };
}
