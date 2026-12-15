/**
 * Height the board frame reserves along its bottom edge: the question cue
 * strip (`--pinned-dock-reserve`, written by QuestionCueDock) plus the setup
 * lane bar (`--board-footer-reserve`). The board surfaces inset by them in CSS
 * and the console tiler and camera subtract them.
 */
function readPx(frame: HTMLElement, name: string): number {
  const value = parseFloat(frame.style.getPropertyValue(name));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function pinnedDockReserve(frame: HTMLElement): number {
  return readPx(frame, '--pinned-dock-reserve') + readPx(frame, '--board-footer-reserve');
}
