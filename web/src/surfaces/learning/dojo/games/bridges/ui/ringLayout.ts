/**
 * Where a cave is drawn.
 *
 * Floor dimensions, not derived ones: a five-cavern cave and an eight-cavern
 * cave draw into the same box, so a small level never scales up to fill the
 * stage. Caverns sit on a fixed circle, clockwise from the top, so cavern i is
 * always ring slot i and the same level always looks the same.
 *
 * That last fact is why the level generators number their caves ALONG the ring:
 * the labelling is the layout, so a shape labelled consecutively draws without
 * crossed tunnels and a shuffled one draws as a hairball. The engine test
 * measures crossings against this function to keep it that way.
 */
export const VIEW_W = 336;
export const VIEW_H = 300;
export const NODE_R = 21;

const CX = 168;
const CY = 150;
const RING = 104;

export interface RingPoint {
  x: number;
  y: number;
}

export function ringPoint(index: number, total: number): RingPoint {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(total, 1);
  return { x: CX + RING * Math.cos(angle), y: CY + RING * Math.sin(angle) };
}
