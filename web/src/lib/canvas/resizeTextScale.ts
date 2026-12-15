export interface BoxSize {
  width: number;
  height: number;
}

/**
 * How much the text inside a resizable canvas part (a diagram component, a
 * flowchart shape, a scene node) grows with it: the smaller of its width and
 * height ratios over the size it is drawn at, so the text keeps fitting the
 * box. Never below 1 — a part at or under its natural size keeps its text —
 * and capped so a huge box does not turn its label into a poster.
 */
type MaybeSize = { width?: number | undefined; height?: number | undefined };

export function resizeTextScale(
  size: MaybeSize,
  base: MaybeSize | null | undefined,
  max = 4,
): number {
  if (!base?.width || !base.height || !size.width || !size.height) return 1;
  const ratio = Math.min(size.width / base.width, size.height / base.height);
  if (!Number.isFinite(ratio) || ratio <= 1) return 1;
  return Math.round(Math.min(max, ratio) * 100) / 100;
}
