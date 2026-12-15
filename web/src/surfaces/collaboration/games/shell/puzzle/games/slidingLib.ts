/**
 * Photo Slide's pure board rules: solvable shuffles, the solved check, and the
 * canvas layout of the tiles (plus the frame, and the last tile once solved).
 */
import type { Node } from '@xyflow/react';
import { IMG_H, IMG_W } from '../catArt';

export const SLIDE_MARGIN = 40;

type TileData = {
  tile: number;
  rows: number;
  cols: number;
  art: 'cat' | string;
  showNumber: boolean;
  reveal?: boolean | undefined;
  fx?: 'miss' | undefined;
  fxKey?: number | undefined;
};
export type TileFlowNode = Node<TileData, 'tile'>;

/** slots[i] = tile at slot i (row-major), null = the gap. */
export function shuffledSlots(rows: number, cols: number): (number | null)[] {
  const n = rows * cols;
  const slots: (number | null)[] = [...Array(n - 1).keys(), null];
  let empty = n - 1;
  let prev = -1;
  const neighbours = (slot: number): number[] => {
    const r = Math.floor(slot / cols);
    const c = slot % cols;
    const out: number[] = [];
    if (r > 0) out.push(slot - cols);
    if (r < rows - 1) out.push(slot + cols);
    if (c > 0) out.push(slot - 1);
    if (c < cols - 1) out.push(slot + 1);
    return out;
  };
  for (let k = 0; k < 60 * n || (k < 5000 && slots.every((t, i) => t === null || t === i)); k++) {
    const options = neighbours(empty).filter((s) => s !== prev);
    const pick = options[Math.floor(Math.random() * options.length)]!;
    slots[empty] = slots[pick] ?? null;
    slots[pick] = null;
    prev = empty;
    empty = pick;
  }
  return slots;
}

export function isSolved(slots: (number | null)[]): boolean {
  return slots.every((t, i) => t === null || t === i);
}

/** The board's nodes: the frame, every placed tile, and the missing tile once solved. */
export function slideNodes({
  slots,
  rows,
  cols,
  art,
  showNumbers,
  shake,
  done,
}: {
  slots: (number | null)[];
  rows: number;
  cols: number;
  art: 'cat' | string;
  showNumbers: boolean;
  shake: { id: string; key: number } | null;
  done: boolean;
}): TileFlowNode[] {
  const tileW = IMG_W / cols;
  const tileH = IMG_H / rows;
  const out: TileFlowNode[] = [
    {
      id: 'frame',
      type: 'frame',
      position: { x: SLIDE_MARGIN - 8, y: SLIDE_MARGIN - 8 },
      width: IMG_W + 16,
      height: IMG_H + 16,
      draggable: false,
      selectable: false,
      data: { w: IMG_W + 16, h: IMG_H + 16 },
    } as unknown as TileFlowNode,
  ];
  slots.forEach((tile, slot) => {
    if (tile === null) return;
    const r = Math.floor(slot / cols);
    const c = slot % cols;
    out.push({
      id: `tile-${tile}`,
      type: 'tile',
      position: { x: SLIDE_MARGIN + c * tileW, y: SLIDE_MARGIN + r * tileH },
      width: tileW,
      height: tileH,
      draggable: false,
      data: {
        tile,
        rows,
        cols,
        art,
        showNumber: showNumbers,
        fx: shake?.id === `tile-${tile}` ? 'miss' : undefined,
        fxKey: shake?.id === `tile-${tile}` ? shake.key : undefined,
      },
    });
  });
  if (done) {
    // Reveal the missing tile to complete the photo.
    const empty = slots.indexOf(null);
    const missing = rows * cols - 1;
    const r = Math.floor(empty / cols);
    const c = empty % cols;
    out.push({
      id: `tile-${missing}-reveal`,
      type: 'tile',
      position: { x: SLIDE_MARGIN + c * tileW, y: SLIDE_MARGIN + r * tileH },
      width: tileW,
      height: tileH,
      draggable: false,
      data: {
        tile: missing,
        rows,
        cols,
        art,
        showNumber: false,
        reveal: true,
      },
    });
  }
  return out;
}
