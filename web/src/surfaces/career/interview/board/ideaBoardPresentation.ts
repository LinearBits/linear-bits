/**
 * Presentation mode turns the board into slides: an overview of everything,
 * then each section in reading order (rows top to bottom, left to right in a
 * row), then any cards outside sections. A board with no sections presents
 * its cards one by one. Slides are world rectangles; the presenter frames
 * each one and spotlights it.
 */
import { boundsOf } from './ideaBoardGeometry';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';

type Rect = { x: number; y: number; width: number; height: number };

/** Start presenting the board (optionally from a slide id such as `section:<id>`). */
export const PRESENT_BOARD_EVENT = 'linear-pad:present-board';

export function requestBoardPresentation(fromSlide?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PRESENT_BOARD_EVENT, { detail: { from: fromSlide } }));
}

export interface PresentationSlide {
  id: string;
  title: string;
  /** Section label or card kind, shown above the title. */
  eyebrow: string;
  kind: 'overview' | 'section' | 'cards' | 'card' | 'view';
  rect: Rect;
  /** Cards on the slide. */
  count: number;
  /** Speaker notes: the presenter's eyes only. */
  notes?: string;
  /** Frame this instead of `rect` (a "zoom into this card" override). */
  focus?: Rect;
  /** Above 1 frames closer, below 1 wider. */
  scale?: number;
}

/** Cards on their own become one slide each up to this many; more share one slide. */
const CARD_SLIDE_LIMIT = 24;

/** Reading order: rows (items whose tops sit within half a row's height), then left to right. */
export function readingOrder<T extends Rect>(items: readonly T[]): T[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: T[][] = [];
  for (const item of sorted) {
    const row = rows[rows.length - 1];
    const head = row?.[0];
    if (row && head && item.y < head.y + head.height / 2) row.push(item);
    else rows.push([item]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
}

/** Partition notes by valid section id in a single O(N) pass. */
export function groupNotesBySection<T extends { sectionId?: string | null | undefined }>(
  sections: readonly { id: string }[],
  notes: readonly T[],
): { bySection: Map<string, T[]>; unsorted: T[] } {
  const sectionIds = new Set(sections.map((section) => section.id));
  const bySection = new Map<string, T[]>();
  const unsorted: T[] = [];
  for (const note of notes) {
    if (note.sectionId && sectionIds.has(note.sectionId)) {
      const list = bySection.get(note.sectionId);
      if (list) list.push(note);
      else bySection.set(note.sectionId, [note]);
    } else {
      unsorted.push(note);
    }
  }
  return { bySection, unsorted };
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function buildPresentationSlides(
  board: { notes: readonly IdeaNote[]; sections: readonly IdeaSection[] },
  sizeOf: (note: IdeaNote) => { width: number; height: number },
  kindLabel: (kind: IdeaNote['kind']) => string = (kind) => kind,
): PresentationSlide[] {
  const noteRect = (note: IdeaNote): Rect => ({ x: note.x, y: note.y, ...sizeOf(note) });
  const sectionIds = new Set(board.sections.map((section) => section.id));
  const all = boundsOf([
    ...board.notes.map(noteRect),
    ...board.sections.map(({ x, y, width, height }) => ({ x, y, width, height })),
  ]);
  if (!all) return [];

  const slides: PresentationSlide[] = [];
  const countBySection = new Map<string, number>();
  const loose: (typeof board.notes)[number][] = [];
  for (const note of board.notes) {
    if (note.sectionId && sectionIds.has(note.sectionId)) {
      countBySection.set(note.sectionId, (countBySection.get(note.sectionId) ?? 0) + 1);
    } else {
      loose.push(note);
    }
  }
  const sections = readingOrder(board.sections);
  sections.forEach((section, index) => {
    const count = countBySection.get(section.id) ?? 0;
    slides.push({
      id: `section:${section.id}`,
      title: section.title.trim() || `Section ${index + 1}`,
      eyebrow: section.label.trim() || plural(count, 'card'),
      kind: 'section',
      rect: { x: section.x, y: section.y, width: section.width, height: section.height },
      count,
    });
  });

  if (loose.length && (sections.length || loose.length > CARD_SLIDE_LIMIT)) {
    slides.push({
      id: 'cards:loose',
      title: sections.length ? 'Around the board' : 'All cards',
      eyebrow: plural(loose.length, 'card'),
      kind: 'cards',
      rect: boundsOf(loose.map(noteRect)) ?? all,
      count: loose.length,
    });
  } else if (loose.length) {
    const placed = loose.map((card) => ({ ...noteRect(card), card }));
    for (const { card, x, y, width, height } of readingOrder(placed)) {
      slides.push({
        id: `card:${card.id}`,
        title: card.title.trim() || 'Untitled card',
        eyebrow: kindLabel(card.kind),
        kind: 'card',
        rect: { x, y, width, height },
        count: 1,
      });
    }
  }

  // One slide is the whole board already; more get the overview first.
  if (slides.length !== 1) {
    slides.unshift({
      id: 'overview',
      title: 'Overview',
      eyebrow: `${plural(board.sections.length, 'section')} · ${plural(board.notes.length, 'card')}`,
      kind: 'overview',
      rect: all,
      count: board.notes.length,
    });
  }
  return slides;
}

/** The viewport that frames `rect` in a `width`×`height` stage with `pad` around it. */
export function frameRect(
  rect: Rect,
  stage: { width: number; height: number },
  options: { pad?: number; minZoom?: number; maxZoom?: number } = {},
): { x: number; y: number; zoom: number } {
  const pad = options.pad ?? 48;
  const zoom = Math.max(
    options.minZoom ?? 0.1,
    Math.min(
      options.maxZoom ?? 1.6,
      (stage.width - pad * 2) / Math.max(1, rect.width),
      (stage.height - pad * 2) / Math.max(1, rect.height),
    ),
  );
  return {
    zoom,
    x: stage.width / 2 - (rect.x + rect.width / 2) * zoom,
    y: stage.height / 2 - (rect.y + rect.height / 2) * zoom,
  };
}
