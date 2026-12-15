import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { channelFor, STAGE_MUTE_CHANNELS } from '@/lib/canvas/consoleChannels';

/**
 * Stage mode node flags: mute the host-only channels and clear every maximize
 * so the grid can tile the candidate-facing surfaces (whiteboard AND code)
 * side by side — maximizing either one would hide the other entirely.
 */
export function applyStageModeFlags(nodes: PanelFlowNode[]): PanelFlowNode[] {
  return nodes.map((n) => {
    const ch = channelFor(n.data?.kind)?.kind;
    if (!ch) return n;
    const mute = (STAGE_MUTE_CHANNELS as readonly string[]).includes(ch);
    return {
      ...n,
      data: {
        ...n.data,
        unplugged: mute ? true : (n.data as { unplugged?: boolean }).unplugged,
        maximized: false,
      },
    };
  });
}

/**
 * A saved console layout exists when it mutes channels OR pins a maximized
 * panel — a maximize-only save must still be restored on boot.
 */
export function hasSavedConsoleLayout(prefs: {
  mutedChannels: string[];
  maximizedKind?: string | null;
}): boolean {
  return prefs.mutedChannels.length > 0 || prefs.maximizedKind != null;
}

/**
 * Prep→live board merge guard. The merged board includes host-only ops panels
 * (session/evaluation), so only the HOST may run the merge — a guest whose
 * move permission makes canModifyCanvas true must never acquire them.
 */
export function shouldMergeLiveBoard(opts: {
  alreadyMerged: boolean;
  isHost: boolean;
  canModifyCanvas: boolean;
}): boolean {
  return !opts.alreadyMerged && opts.isHost && opts.canModifyCanvas;
}

export interface ChannelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Whether a console board's visible channel geometry is broken enough to
 * re-dock: two panels materially overlapping (more than a quarter of the
 * smaller one — gutter-adjacent tiles never trip this), or a panel escaped
 * past the band edge by more than `slack`, where the pinned console viewport
 * can never reach it. Docked grids produced by layoutConsolePanels are always
 * clean, so healing converges instead of looping.
 */
export function consoleBoardNeedsRedock(
  rects: ChannelRect[],
  band: { width: number; height: number } | null,
  slack = 48,
): boolean {
  const escaped = (r: ChannelRect) =>
    !!band &&
    (r.x < -slack ||
      r.y < -slack ||
      r.x + r.w > band.width + slack ||
      r.y + r.h > band.height + slack);
  const overlaps = (a: ChannelRect, b: ChannelRect) => {
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix <= 0 || iy <= 0) return false;
    const minArea = Math.max(1, Math.min(a.w * a.h, b.w * b.h));
    return (ix * iy) / minArea > 0.25;
  };
  return rects.some(escaped) || rects.some((a, i) => rects.some((b, j) => j > i && overlaps(a, b)));
}
