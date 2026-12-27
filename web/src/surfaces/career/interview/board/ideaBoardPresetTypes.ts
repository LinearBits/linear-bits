import {
  type IdeaColor,
  type IdeaKind,
  type IdeaLinkColor,
  type IdeaLinkDash,
  type IdeaLinkMarker,
  type IdeaLinkRelation,
  type IdeaShape,
  type IdeaStatus,
} from './ideaBoardDocument';
import type { IdeaLinkPath, Rect } from './ideaBoardGeometry';
import { SECTION_GAP, SECTION_INSET, SECTION_LIMITS, sectionInsetTop } from './ideaSectionActions';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

type Meta = Record<string, string | number | boolean>;

export interface BlueprintSection {
  key: string;
  title: string;
  color: IdeaColor;
  label?: string | undefined;
  description?: string | undefined;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BlueprintNote {
  key: string;
  sectionKey?: string | null | undefined;
  kind: IdeaKind;
  title: string;
  body?: string | undefined;
  color?: IdeaColor | undefined;
  tags?: string[] | undefined;
  meta?: Meta | undefined;
  status?: IdeaStatus | undefined;
  assignee?: string | undefined;
  priority?: boolean | undefined;
  shape?: IdeaShape | undefined;
  language?: string | undefined;
  referenceId?: string | undefined;
  palaceId?: string | undefined;
  media?: string | undefined;
  strokes?: string[] | undefined;
  /** Rich block-editor content (JSON); plain `body` is used when absent. */
  blocksJson?: string | undefined;
  /** Draft.js raw content for text cards. */
  rich?: string | undefined;
  x: number;
  y: number;
  width?: number | undefined;
  height?: number | undefined;
}

export interface BlueprintLink {
  from: string;
  to: string;
  label?: string | undefined;
  relation?: IdeaLinkRelation | undefined;
  weight?: number | undefined;
  path?: IdeaLinkPath | undefined;
  color?: IdeaLinkColor | undefined;
  dash?: IdeaLinkDash | undefined;
  marker?: IdeaLinkMarker | undefined;
  animated?: boolean | undefined;
}

export interface BoardBlueprint {
  sections: BlueprintSection[];
  notes: BlueprintNote[];
  links: BlueprintLink[];
}

export type BoardPresetCategory =
  'Interview' | 'Hiring' | 'Team' | 'Thinking' | 'Planning' | 'Engineering' | 'Video';
export const BOARD_PRESET_CATEGORIES: readonly BoardPresetCategory[] = [
  'Interview',
  'Hiring',
  'Team',
  'Thinking',
  'Planning',
  'Engineering',
  'Video',
];

export interface BoardPreset extends BoardBlueprint {
  id: string;
  title: string;
  description: string;
  category: BoardPresetCategory;
  /** Extra search words. */
  keywords: string[];
}

/**
 * The board API calls a blueprint needs (a fake in tests). `noteRoom` (what
 * the document still takes), `allNotes` and `allSections` (every page;
 * `notes`/`sections` when absent) and `links` feed the capacity check and
 * `transact` folds the insert into one Yjs transaction; fakes may leave them out.
 */
export type BlueprintBoard = Partial<Pick<IdeaBoardApi, 'allNotes' | 'allSections' | 'noteRoom'>> &
  Pick<
    IdeaBoardApi,
    | 'checkpoint'
    | 'transact'
    | 'notes'
    | 'sections'
    | 'links'
    | 'addSection'
    | 'updateSection'
    | 'addNote'
    | 'updateNote'
    | 'updateNoteBlocks'
    | 'addLink'
  >;

// ---------------------------------------------------------------------------
// Card sizes (kept in step with each kind's default; the gallery preview and
// centring only need them approximately).

const TEXT_SIZE = { width: 260, height: 176 };
const KIND_SIZES: Partial<Record<IdeaKind, { width: number; height: number }>> = {
  metric: { width: 288, height: 204 },
  code: { width: 400, height: 260 },
  problem: { width: 360, height: 300 },
  room: { width: 320, height: 272 },
  interview: { width: 420, height: 500 },
  tool: { width: 480, height: 540 },
  whiteboard: { width: 720, height: 520 },
  image: { width: 300, height: 220 },
  doc: { width: 360, height: 320 },
  app: { width: 300, height: 168 },
  animation: { width: 520, height: 560 },
};
/** Space between neighbouring lanes; tight enough that a template reads as one board. */
const LANE_GAP = 40;

export function blueprintCardSize(note: Pick<BlueprintNote, 'kind' | 'width' | 'height'>): {
  width: number;
  height: number;
} {
  const base = KIND_SIZES[note.kind] ?? TEXT_SIZE;
  return { width: note.width ?? base.width, height: note.height ?? base.height };
}

/** Bounding box of every section and card in a blueprint (null when empty). */
export function blueprintBounds(blueprint: BoardBlueprint): Rect | null {
  const rects: Rect[] = [
    ...blueprint.sections.map(({ x, y, width, height }) => ({ x, y, width, height })),
    ...blueprint.notes.map((note) => ({ x: note.x, y: note.y, ...blueprintCardSize(note) })),
  ];
  if (!rects.length) return null;
  const minX = Math.min(...rects.map((rect) => rect.x));
  const minY = Math.min(...rects.map((rect) => rect.y));
  const maxX = Math.max(...rects.map((rect) => rect.x + rect.width));
  const maxY = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// Layout builders: lanes of sections with cards in a grid, so templates read
// as data without hand-placing every coordinate.

export type CardSpec = Omit<BlueprintNote, 'x' | 'y' | 'sectionKey' | 'kind'> & { kind?: IdeaKind };

interface LaneSpec {
  key: string;
  title: string;
  color: IdeaColor;
  label?: string;
  description?: string;
  /** Cards per row (default 1). */
  cols?: number;
  cards: CardSpec[];
}

export function lanes(
  specs: LaneSpec[],
  options: { x?: number; y?: number; gap?: number; direction?: 'row' | 'column' } = {},
): Pick<BoardBlueprint, 'sections' | 'notes'> {
  const gap = options.gap ?? LANE_GAP;
  let cursorX = options.x ?? 0;
  let cursorY = options.y ?? 0;
  const sections: BlueprintSection[] = [];
  const notes: BlueprintNote[] = [];
  for (const spec of specs) {
    const cols = Math.max(1, spec.cols ?? 1);
    const sizes = spec.cards.map((card) =>
      blueprintCardSize({ kind: card.kind ?? 'idea', ...card }),
    );
    const cellW = Math.max(TEXT_SIZE.width, ...sizes.map((size) => size.width));
    const cellH = Math.max(TEXT_SIZE.height, ...sizes.map((size) => size.height));
    const rows = Math.max(1, Math.ceil(spec.cards.length / cols));
    const width = Math.max(
      SECTION_LIMITS.minWidth,
      SECTION_INSET.left + cols * cellW + (cols - 1) * SECTION_GAP + SECTION_INSET.right,
    );
    // Same top inset tidy-up uses, so a wrapped description never sits under the first row.
    const top = sectionInsetTop({ width, description: spec.description ?? '' });
    const height = Math.max(
      SECTION_LIMITS.minFrameHeight,
      top + rows * cellH + (rows - 1) * SECTION_GAP + SECTION_INSET.bottom,
    );
    sections.push({
      key: spec.key,
      title: spec.title,
      color: spec.color,
      label: spec.label,
      description: spec.description,
      x: cursorX,
      y: cursorY,
      width,
      height,
    });
    spec.cards.forEach((card, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      notes.push({
        ...card,
        kind: card.kind ?? 'idea',
        sectionKey: spec.key,
        x: cursorX + SECTION_INSET.left + col * (cellW + SECTION_GAP),
        y: cursorY + top + row * (cellH + SECTION_GAP),
      });
    });
    if (options.direction === 'column') cursorY += height + gap;
    else cursorX += width + gap;
  }
  return { sections, notes };
}

/** A chain of `leads` links through the given card keys. */
export function chain(...keys: string[]): BlueprintLink[] {
  return keys.slice(1).map((to, index) => ({ from: keys[index]!, to, relation: 'leads' }));
}

export const minutes = (value: number): Meta => ({ minutes: value });
