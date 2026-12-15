/**
 * Assembled mind-map jigsaw layout: a tall core column flanked by two branch
 * columns. Pieces tile a CSS grid whose tracks are the piece *content* boxes,
 * so facing edges touch exactly and every branch tab seats inside the core
 * socket it faces — the outline is the only thing that crosses the seam.
 *
 * Slot order: 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right.
 * Outer branch edges carry no joint: nothing connects there.
 */
export const ASSEMBLED = {
  /**
   * Fallback socket fractions, matching a zero-gap grid. The board re-derives
   * them from the measured tab positions, so the real gap/height never has to
   * be encoded here.
   */
  core: [
    { side: 'left', at: 0.25 },
    { side: 'right', at: 0.25 },
    { side: 'left', at: 0.75 },
    { side: 'right', at: 0.75 },
  ],
  /** Each branch's single tab, centred on the edge that faces the core. */
  branch: [
    { side: 'right', at: 0.5 },
    { side: 'left', at: 0.5 },
    { side: 'right', at: 0.5 },
    { side: 'left', at: 0.5 },
  ],
} as const;
