import { type BentoRect, type BentoSize } from './studioBento';

/**
 * Optional mosaic bottom inset when a caller wants panels to clear the floating
 * spine in layout space. Learn Studio prefers full-bleed fill + CSS clearance.
 */
export const STUDIO_MODES_DOCK_RESERVE = 60;

/** Outer mosaic gutter — zero for edge-to-edge stage fill. */
export const STUDIO_EDGE_PAD = 0;

/**
 * Whether a studio mosaic panel should omit its node header.
 * Problem always keeps a header — it hosts Fit / Reset / Unlock.
 * Overview hosts title / Diff / Pattern / Guide on the book page itself.
 * Run owns its own top toolbar, so the redundant "Run" chrome goes away.
 * Collapsed rails always show chrome so the panel can be restored.
 */
export function studioPanelHidesHeader(kind: string, collapsed: boolean): boolean {
  if (collapsed) return false;
  return kind === 'overview' || kind === 'recall' || kind === 'run';
}

export interface StudioBentoInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Canvas inset under the shell top bar.
 * Flush by default; pass `reserveModesDock: true` to leave a layout gap for the spine.
 */
export function studioBentoChromeInset(
  _size: BentoSize,
  options?: { reserveModesDock?: boolean },
): StudioBentoInset {
  const reserve = options?.reserveModesDock === true ? STUDIO_MODES_DOCK_RESERVE : 0;
  return {
    top: STUDIO_EDGE_PAD,
    right: STUDIO_EDGE_PAD,
    bottom: STUDIO_EDGE_PAD + reserve,
    left: STUDIO_EDGE_PAD,
  };
}

/** Full usable band for the workflow mosaic. */
export function studioContentRect(
  size: BentoSize,
  options?: { reserveModesDock?: boolean },
): BentoRect {
  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const reserve = options?.reserveModesDock === true ? STUDIO_MODES_DOCK_RESERVE : 0;
  const bottom = STUDIO_EDGE_PAD + reserve;
  return {
    x: STUDIO_EDGE_PAD,
    y: STUDIO_EDGE_PAD,
    w: Math.max(0, width - STUDIO_EDGE_PAD * 2),
    h: Math.max(0, height - STUDIO_EDGE_PAD - bottom),
  };
}

/**
 * When a studio mosaic panel is maximized, it fills the content band and sibling
 * content nodes are hidden.
 */
export function withStudioMaximize<
  T extends {
    id: string;
    hidden?: boolean;
    position?: { x: number; y: number };
    width?: number;
    height?: number;
    data?: unknown;
  },
>(nodes: T[], maximizedId: string | null, content: BentoRect): Array<T & { hidden: boolean }> {
  if (!maximizedId) {
    return nodes.map((node) => {
      const data =
        node.data && typeof node.data === 'object'
          ? { ...(node.data as Record<string, unknown>), maximized: false }
          : node.data;
      return { ...node, hidden: false, data };
    });
  }

  return nodes.map((node) => {
    if (node.id === maximizedId) {
      const data =
        node.data && typeof node.data === 'object'
          ? { ...(node.data as Record<string, unknown>), maximized: true }
          : { maximized: true };
      return {
        ...node,
        hidden: false,
        position: { x: content.x, y: content.y },
        width: content.w,
        height: content.h,
        data,
      };
    }
    const data =
      node.data && typeof node.data === 'object'
        ? { ...(node.data as Record<string, unknown>), maximized: false }
        : node.data;
    return { ...node, hidden: true, data };
  });
}
