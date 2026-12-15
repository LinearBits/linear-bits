/**
 * Stacked groups: a group can fan its cards into a deck, each card offset by
 * one header so every title stays readable — first card at the back, newest
 * in front (a card with `meta.stackFront` goes in front instead). Stacking is display-only: the cards keep their stored positions,
 * so spreading the group again puts every card back where it was.
 */
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import type { Rect } from './ideaBoardGeometry';
import { readingOrder } from './ideaBoardPresentation';
import { SECTION_INSET, sectionInsetTop } from './ideaSectionActions';

/** One card header (30px) plus a little air: what each card behind shows. */
export const STACK_STEP = 40;
/** Far out the titles grow to stay readable, so the deck opens up to keep them apart. */
export const STACK_STEP_FAR = 100;
/** Stacked cards are at least this wide, inside the frame. */
const STACK_MIN_WIDTH = 320;

export interface SectionStack {
  /** Each member's drawn rect, in stack order (back to front). */
  rects: Map<string, Rect>;
  /** Back-to-front order, for the stacking layer. */
  order: string[];
  /** The frame's drawn height while stacked. */
  height: number;
}

export function stackSection(
  section: Pick<IdeaSection, 'x' | 'y' | 'width' | 'description'>,
  members: readonly IdeaNote[],
  sizeOf: (note: IdeaNote) => { width: number; height: number },
  step = STACK_STEP,
): SectionStack {
  const top = section.y + sectionInsetTop(section);
  const left = section.x + SECTION_INSET.left;
  const room = Math.max(160, section.width - SECTION_INSET.left - SECTION_INSET.right);
  const reading = readingOrder(
    members.map((note) => ({ note, x: note.x, y: note.y, width: 1, height: 1 })),
  ).map((item) => item.note);
  // A card marked `meta.stackFront` leads its deck: drawn in front, fully showing.
  const ordered = [
    ...reading.filter((note) => note.meta?.stackFront !== true),
    ...reading.filter((note) => note.meta?.stackFront === true),
  ];
  const rects = new Map<string, Rect>();
  let bottom = top;
  ordered.forEach((note, index) => {
    const size = sizeOf(note);
    // A deck reads like a list: every card takes the frame's width (display-only).
    const width = Math.max(room, Math.min(size.width, STACK_MIN_WIDTH));
    const rect = { x: left, y: top + index * step, width, height: size.height };
    rects.set(note.id, rect);
    bottom = Math.max(bottom, rect.y + rect.height);
  });
  return {
    rects,
    order: ordered.map((note) => note.id),
    height: Math.max(SECTION_INSET.top + 80, bottom - section.y + SECTION_INSET.bottom),
  };
}
