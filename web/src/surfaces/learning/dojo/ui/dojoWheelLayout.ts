export interface WheelPoint {
  /** CSS left as % of container (0–100). */
  x: number;
  /** CSS top as % of container (0–100). */
  y: number;
  /** Angle in degrees (0 = top, clockwise). */
  angleDeg: number;
}

/**
 * Evenly distribute `count` nodes on a circle.
 * `startDeg` is degrees from the top (12 o'clock), clockwise.
 * `radiusPct` is distance from center as a % of the smaller container axis
 * (applied equally to x/y so the ring reads circular in a square stage).
 */
export function wheelPoints(
  count: number,
  opts?: { startDeg?: number; radiusPct?: number },
): WheelPoint[] {
  if (count <= 0) return [];
  const startDeg = opts?.startDeg ?? -90;
  const radiusPct = opts?.radiusPct ?? 46;
  const step = 360 / count;
  return Array.from({ length: count }, (_, i) => {
    const angleDeg = startDeg + i * step;
    const rad = (angleDeg * Math.PI) / 180;
    return {
      angleDeg,
      x: 50 + radiusPct * Math.cos(rad),
      y: 50 + radiusPct * Math.sin(rad),
    };
  });
}
