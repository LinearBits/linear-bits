/**
 * How big a similarity tree card is for what it shows, so each card fits its
 * content: a room card is as tall as its scene at the card's width, a code
 * card as wide as its longest line and as tall as its lines, and a locked
 * view folds to its one-line notice. Measured off the notebook card: a 36px
 * header and 21px of frame, Type-along rows of 20px in 12px mono.
 */
import type { TreeView } from './similarityTreeView';

export interface TreeCardSize {
  width: number;
  height: number;
}

export interface TreeCardContent {
  view: TreeView;
  /** Width over height of the room's scene (null: not known). */
  roomAspect: number | null;
  /** The problem has more than one room (the card shows a room switcher). */
  manyRooms: boolean;
  /** The reference code for this viewer: text, null when there is none, undefined while unknown. */
  code: string | null | undefined;
  /** The problem's room hints or solution are walled for this viewer. */
  locked: boolean;
}

const BASE_WIDTH = 620;
/** A walled or empty view: its one-line notice and the notes line. */
const LOCKED = 150;
/** Card header plus frame. */
const CHROME = 57;
/** Room card: padding, place and cue lines and the mnemonic notes line. */
const ROOM_TEXT = 96;
const ROOM_SWITCHER = 32;
const ART_INSET = 15;
const DEFAULT_ASPECT = 16 / 9;
/** Code card: Type-along toolbar, footer and the surface's own padding. */
const CODE_CHROME = 112;
const CODE_ROW = 20;
const CODE_CHAR = 7.3;
/** Line-number gutter, surface padding and card frame around the longest line. */
const CODE_GUTTER = 118;
const TAB = 4;

export const TREE_CARD_LIMITS = {
  minWidth: BASE_WIDTH,
  maxWidth: 980,
  minHeight: LOCKED,
  maxHeight: 1000,
} as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function codeSize(code: string): TreeCardSize {
  const lines = code.replace(/\s+$/, '').split('\n');
  const widest = Math.max(0, ...lines.map((line) => line.replace(/\t/g, ' '.repeat(TAB)).length));
  return {
    width: clamp(
      Math.round(CODE_GUTTER + widest * CODE_CHAR),
      TREE_CARD_LIMITS.minWidth,
      TREE_CARD_LIMITS.maxWidth,
    ),
    height: clamp(CHROME + CODE_CHROME + lines.length * CODE_ROW, 300, TREE_CARD_LIMITS.maxHeight),
  };
}

/** The size that fits `content`, or null while it is not known yet (code still loading). */
export function treeCardSize(content: TreeCardContent): TreeCardSize | null {
  switch (content.view) {
    case 'room': {
      if (content.locked)
        return { width: BASE_WIDTH, height: LOCKED + (content.manyRooms ? ROOM_SWITCHER : 0) };
      const aspect =
        content.roomAspect && content.roomAspect > 0.4 ? content.roomAspect : DEFAULT_ASPECT;
      const art = (BASE_WIDTH - ART_INSET) / aspect;
      return {
        width: BASE_WIDTH,
        height: Math.round(
          clamp(
            CHROME + ROOM_TEXT + (content.manyRooms ? ROOM_SWITCHER : 0) + art,
            TREE_CARD_LIMITS.minHeight,
            TREE_CARD_LIMITS.maxHeight,
          ),
        ),
      };
    }
    case 'code':
      if (content.locked || content.code === null) return { width: BASE_WIDTH, height: LOCKED };
      return content.code === undefined ? null : codeSize(content.code);
    case 'problem':
      return { width: BASE_WIDTH, height: 680 };
  }
}
