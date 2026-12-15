/**
 * Ideas-board templates as data (Strudel Flow's presets): sections, cards and
 * links in a template-local coordinate space, dropped onto the board around an
 * anchor by `applyBoardBlueprint`. Shared boards (`ideaBoardShare.ts`) use the
 * same blueprint shape, so a template and an imported board land the same way.
 */
import {
  IDEA_NOTE_LIMIT,
  IDEA_SECTION_LIMIT,
  type IdeaColor,
  type IdeaKind,
  type IdeaLinkColor,
  type IdeaLinkDash,
  type IdeaLinkMarker,
  type IdeaLinkRelation,
  type IdeaNotePreset,
  type IdeaShape,
  type IdeaStatus,
} from './ideaBoardDocument';
import type { IdeaLinkPath, Rect } from './ideaBoardGeometry';
import {
  BOARD_LINK_MAX,
  SECTION_GAP,
  SECTION_INSET,
  SECTION_LIMITS,
  sectionInsetTop,
} from './ideaSectionActions';
import { SYSTEM_DESIGN_TEMPLATES, type SystemDesignTemplateSpec } from './ideaSystemTemplates';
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
  'Interview' | 'Hiring' | 'Team' | 'Thinking' | 'Planning' | 'Video';
export const BOARD_PRESET_CATEGORIES: readonly BoardPresetCategory[] = [
  'Interview',
  'Hiring',
  'Team',
  'Thinking',
  'Planning',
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

// ---------------------------------------------------------------------------
// Apply

/** Shown on add-to-board controls a viewer cannot use. */
export const NEEDS_EDIT_ACCESS = 'Needs edit access';

/**
 * Whether this viewer may add cards and sections (templates, imports, library
 * picks, the app inbox). A comment-only guest's `canEdit` stays true for
 * comments and votes, but every add is refused.
 */
export function hasBoardEditAccess(board: {
  canEdit?: boolean | undefined;
  guestAccess?: IdeaBoardApi['guestAccess'] | undefined;
}): boolean {
  return !!board.canEdit && (board.guestAccess ?? 'edit') === 'edit';
}

export interface AppliedBlueprint {
  noteIds: string[];
  sectionIds: string[];
  /** Why nothing was added (the board has no room for the whole blueprint). */
  refused?: string | undefined;
  /** What the board declined part-way (the write landed short of the blueprint). */
  shortfall?: string | undefined;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Why `blueprint` does not fit on `board` (null when it does). A template is
 * all or nothing: half a template — empty frames, loose cards, missing links —
 * is worse than a clear "no room".
 */
function blueprintRefusal(
  board: Partial<
    Pick<BlueprintBoard, 'notes' | 'sections' | 'links' | 'allNotes' | 'allSections' | 'noteRoom'>
  >,
  blueprint: BoardBlueprint,
): string | null {
  // The caps are whole-board (every page), like `addIdeaNote` / `addIdeaSection`.
  // The document's own count when the board has one: cards this viewer does
  // not see (a guest's hidden ones) still fill it, private ones do not.
  const room = board.noteRoom
    ? board.noteRoom()
    : IDEA_NOTE_LIMIT - ((board.allNotes ?? board.notes)?.length ?? 0);
  const sections = ((board.allSections ?? board.sections)?.length ?? 0) + blueprint.sections.length;
  const links = (board.links?.length ?? 0) + blueprint.links.length;
  if (blueprint.notes.length > room)
    return `Not enough room: this needs ${plural(blueprint.notes.length, 'card')} and a board holds up to ${IDEA_NOTE_LIMIT} across its pages`;
  if (sections > IDEA_SECTION_LIMIT)
    return `Not enough room: this needs ${plural(blueprint.sections.length, 'section')} and a board holds up to ${IDEA_SECTION_LIMIT} across its pages`;
  if (links > BOARD_LINK_MAX)
    return `Not enough room: this needs ${plural(blueprint.links.length, 'link')} and a board holds up to ${BOARD_LINK_MAX}`;
  return null;
}

/**
 * Drop a blueprint onto the board, centred on `anchor` (board coordinates,
 * usually the viewport centre). Sections first so cards can join them, then
 * cards, then links, all in one Yjs transaction (one observer pass, one
 * network update). A checkpoint before and after keeps the whole insert one
 * undo step. When the board lacks room for all of it, nothing is written and
 * `refused` says why. Read-only boards simply create nothing (the board API
 * refuses), never throw.
 */
export function applyBoardBlueprint(
  board: BlueprintBoard,
  blueprint: BoardBlueprint,
  anchor: { x: number; y: number },
  /**
   * Fixed ids by blueprint key (a study canvas's layout): copies laid out
   * apart merge into one layout. Existing items with those ids are kept.
   */
  ids?: {
    note: (key: string) => string;
    section: (key: string) => string;
    link: (from: string, to: string) => string;
  },
): AppliedBlueprint {
  const bounds = blueprintBounds(blueprint);
  if (!bounds) return { noteIds: [], sectionIds: [] };
  const refused = blueprintRefusal(board, blueprint);
  if (refused) return { noteIds: [], sectionIds: [], refused };
  const dx = Math.round(anchor.x - (bounds.x + bounds.width / 2));
  const dy = Math.round(anchor.y - (bounds.y + bounds.height / 2));
  const sectionIds = new Map<string, string>();
  const noteIds = new Map<string, string>();
  const insert = () => {
    for (const section of blueprint.sections) {
      const point = { x: section.x + dx, y: section.y + dy };
      const id = ids
        ? board.addSection(point, { id: ids.section(section.key) })
        : board.addSection(point);
      if (!id) continue;
      sectionIds.set(section.key, id);
      board.updateSection(id, {
        title: section.title,
        color: section.color,
        label: section.label ?? '',
        description: section.description ?? '',
        width: section.width,
        height: section.height,
      });
    }
    for (const note of blueprint.notes) {
      const sectionId = note.sectionKey ? (sectionIds.get(note.sectionKey) ?? null) : null;
      const preset: IdeaNotePreset = {
        kind: note.kind,
        title: note.title,
        body: note.body,
        color: note.color,
        tags: note.tags,
        meta: note.meta,
        shape: note.shape,
        language: note.language,
        referenceId: note.referenceId,
        palaceId: note.palaceId,
        media: note.media,
        strokes: note.strokes,
        // Formatting (links, files, debrief copies): the plain body follows it.
        rich: note.rich,
        width: note.width,
        height: note.height,
      };
      const point = { x: note.x + dx, y: note.y + dy };
      const id = ids
        ? board.addNote(point, sectionId, preset, { id: ids.note(note.key) })
        : board.addNote(point, sectionId, preset);
      if (!id) continue;
      noteIds.set(note.key, id);
      const change: Parameters<BlueprintBoard['updateNote']>[1] = {};
      if (note.status && note.status !== 'open') change.status = note.status;
      if (note.assignee) change.assignee = note.assignee;
      if (note.priority) change.priority = true;
      if (Object.keys(change).length) board.updateNote(id, change);
      if (note.blocksJson && !note.rich) board.updateNoteBlocks(id, note.blocksJson);
    }
    for (const link of blueprint.links) {
      const source = noteIds.get(link.from);
      const target = noteIds.get(link.to);
      if (!source || !target) continue;
      const style: Parameters<BlueprintBoard['addLink']>[2] = {};
      if (link.relation) style.relation = link.relation;
      if (typeof link.weight === 'number') style.weight = link.weight;
      if (link.path) style.path = link.path;
      if (link.color) style.color = link.color;
      if (link.dash) style.dash = link.dash;
      if (link.marker) style.marker = link.marker;
      if (link.animated) style.animated = true;
      if (ids)
        board.addLink(source, target, style, link.label ?? '', {
          id: ids.link(link.from, link.to),
        });
      else board.addLink(source, target, style, link.label ?? '');
    }
  };
  board.checkpoint();
  inOneTransaction(board, insert);
  board.checkpoint();
  const result: AppliedBlueprint = {
    noteIds: [...noteIds.values()],
    sectionIds: [...sectionIds.values()],
  };
  const missingNotes = blueprint.notes.length - noteIds.size;
  const missingSections = blueprint.sections.length - sectionIds.size;
  if (missingNotes > 0 || missingSections > 0) {
    const missing = [
      missingNotes > 0 ? plural(missingNotes, 'card') : '',
      missingSections > 0 ? plural(missingSections, 'section') : '',
    ].filter(Boolean);
    result.shortfall = `${missing.join(' and ')} could not be added`;
  }
  return result;
}

/**
 * Run `fn` inside one Yjs transaction: nested board writes (each its own
 * `doc.transact`) fold into it, so observers re-read and peers sync once.
 * Boards without `transact` (test fakes) run it directly. Undefined when the
 * board refuses writes (not ready or read-only).
 */
export function inOneTransaction<T>(
  board: Partial<Pick<BlueprintBoard, 'transact'>>,
  fn: () => T,
): T | undefined {
  if (typeof board.transact === 'function') return board.transact((doc) => doc.transact(fn));
  return fn();
}

/**
 * A change to many cards as one transaction per document. Unlike
 * `inOneTransaction` it does not need board-wide write access, so each write
 * keeps its own check (a commenting guest marks their own cards). One write
 * per card made every peer re-read and re-render the whole board once per card.
 */
export function batchBoardWrites(
  board: Partial<Pick<IdeaBoardApi, 'doc' | 'localDoc'>>,
  fn: () => void,
): void {
  const shared = () => (board.doc ? board.doc.transact(fn) : fn());
  if (board.localDoc) board.localDoc.transact(shared);
  else shared();
}

export function applyBoardPreset(
  board: BlueprintBoard,
  preset: BoardPreset,
  anchor: { x: number; y: number },
): AppliedBlueprint {
  return applyBoardBlueprint(board, preset, anchor);
}

// ---------------------------------------------------------------------------
// Search

const haystackCache = new WeakMap<BoardPreset, string>();

function presetHaystack(preset: BoardPreset, useCache: boolean): string {
  let cached = useCache ? haystackCache.get(preset) : undefined;
  if (cached === undefined) {
    let text = `${preset.title} ${preset.description} ${preset.category}`;
    for (let i = 0; i < preset.keywords.length; i++) {
      text += ` ${preset.keywords[i]}`;
    }
    for (let i = 0; i < preset.sections.length; i++) {
      text += ` ${preset.sections[i]!.title}`;
    }
    cached = text.toLowerCase();
    if (useCache) haystackCache.set(preset, cached);
  }
  return cached;
}

/**
 * Every word of `query` must appear (title, description, category, keywords,
 * section names). Templates whose title holds every word come first.
 */
export function searchBoardPresets(
  query: string,
  category: BoardPresetCategory | 'all' = 'all',
  presets: readonly BoardPreset[] = BOARD_PRESETS,
): BoardPreset[] {
  const trimmed = query.trim();
  if (!trimmed && category === 'all') return [...presets];
  const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const useCache = presets === BOARD_PRESETS;
  const matches = presets.filter((preset) => {
    if (category !== 'all' && preset.category !== category) return false;
    if (!words.length) return true;
    const haystack = presetHaystack(preset, useCache);
    return words.every((word) => haystack.includes(word));
  });
  if (!words.length) return matches;
  const inTitle = (preset: BoardPreset) =>
    words.every((word) => preset.title.toLocaleLowerCase().includes(word)) ? 0 : 1;
  return matches
    .map((preset, index) => ({ preset, index, rank: inTitle(preset) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.preset);
}

// ---------------------------------------------------------------------------
// Layout builders: lanes of sections with cards in a grid, so templates read
// as data without hand-placing every coordinate.

type CardSpec = Omit<BlueprintNote, 'x' | 'y' | 'sectionKey' | 'kind'> & { kind?: IdeaKind };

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

function lanes(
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
function chain(...keys: string[]): BlueprintLink[] {
  return keys.slice(1).map((to, index) => ({ from: keys[index]!, to, relation: 'leads' }));
}

const minutes = (value: number): Meta => ({ minutes: value });

// ---------------------------------------------------------------------------
// Templates

const codingInterview: BoardPreset = {
  id: 'coding-interview',
  title: 'Coding interview loop',
  description: 'Understand, plan, code and test a problem in a 45-minute loop.',
  category: 'Interview',
  keywords: ['practice', 'algorithm', 'technical', 'whiteboard'],
  ...lanes([
    {
      key: 'understand',
      title: 'Understand',
      label: '5 min',
      color: 'sky',
      description: 'Restate the problem and pin down inputs, outputs and limits.',
      cards: [
        {
          key: 'clarify',
          kind: 'question',
          title: 'Clarifying questions',
          body: 'Input size? Duplicates? Empty input? Expected output format?',
          meta: minutes(3),
        },
        {
          key: 'examples',
          title: 'Examples and edge cases',
          body: 'Happy path, empty, single item, duplicates, negatives.',
          meta: minutes(2),
        },
      ],
    },
    {
      key: 'plan',
      title: 'Plan',
      label: '10 min',
      color: 'lavender',
      description: 'Say the brute force out loud, then improve it.',
      cards: [
        {
          key: 'brute',
          title: 'Brute force',
          body: 'The simplest correct idea and what it costs.',
          meta: minutes(4),
        },
        {
          key: 'approach',
          kind: 'decision',
          title: 'Pick an approach',
          body: 'Why this one wins on time, space and clarity.',
          meta: { options: 'Hash map\nTwo pointers\nSort first', minutes: 6 },
        },
      ],
    },
    {
      key: 'code',
      title: 'Code',
      label: '20 min',
      color: 'mint',
      description: 'Write clean code and narrate the invariants.',
      cards: [
        {
          key: 'solution',
          kind: 'code',
          title: 'Solution',
          language: 'python',
          body: 'def solve(nums):\n    # narrate the invariant as you go\n    pass\n',
          meta: minutes(20),
        },
      ],
    },
    {
      key: 'test',
      title: 'Test and wrap up',
      label: '10 min',
      color: 'amber',
      description: 'Dry-run, state complexity, discuss follow-ups.',
      cards: [
        {
          key: 'dry-run',
          kind: 'question',
          title: 'Dry-run an example',
          body: 'Trace the code on the trickiest example.',
          meta: minutes(4),
        },
        {
          key: 'complexity',
          title: 'Complexity',
          body: 'Time: O(?)\nSpace: O(?)',
          meta: minutes(2),
        },
        {
          key: 'follow-ups',
          title: 'Follow-ups',
          body: 'Streaming input, memory limits, very large n.',
          meta: minutes(4),
        },
      ],
    },
  ]),
  links: chain('clarify', 'examples', 'brute', 'approach', 'solution', 'dry-run', 'complexity'),
};

const systemDesign: BoardPreset = {
  id: 'system-design',
  title: 'System design interview',
  description: 'Requirements, estimates, high-level design, deep dive and trade-offs.',
  category: 'Interview',
  keywords: ['architecture', 'scalability', 'distributed', 'backend'],
  ...lanes([
    {
      key: 'requirements',
      title: 'Requirements',
      label: '5 min',
      color: 'sky',
      cards: [
        {
          key: 'functional',
          title: 'Functional',
          body: 'What must users be able to do?',
          tags: ['scope'],
        },
        {
          key: 'non-functional',
          title: 'Non-functional',
          body: 'Latency, availability, consistency, durability.',
          tags: ['scope'],
        },
      ],
    },
    {
      key: 'estimates',
      title: 'Estimates',
      label: '5 min',
      color: 'lavender',
      cards: [
        {
          key: 'traffic',
          kind: 'metric',
          title: 'Peak QPS',
          body: 'Daily users × actions ÷ 86,400 × peak factor.',
          meta: { tier: 'input', agg: 'manual', unit: 'req/s' },
        },
        {
          key: 'storage',
          kind: 'metric',
          title: 'Storage per year',
          body: 'Items per day × item size × 365.',
          meta: { tier: 'input', agg: 'manual', unit: 'TB' },
        },
      ],
    },
    {
      key: 'design',
      title: 'High-level design',
      label: '15 min',
      color: 'mint',
      cards: [
        { key: 'api', title: 'API', body: 'Endpoints, request and response shapes.' },
        { key: 'data', title: 'Data model', body: 'Entities, keys, access patterns.' },
        {
          key: 'components',
          title: 'Components',
          body: 'Clients → load balancer → services → storage.',
        },
      ],
    },
    {
      key: 'deep-dive',
      title: 'Deep dive',
      label: '15 min',
      color: 'amber',
      cards: [
        {
          key: 'bottleneck',
          kind: 'question',
          title: 'Where does it break first?',
          body: 'Hot keys, fan-out, write amplification.',
        },
        { key: 'scale', title: 'Scaling plan', body: 'Caching, sharding, queues, replicas.' },
      ],
    },
    {
      key: 'wrap',
      title: 'Trade-offs',
      label: '5 min',
      color: 'rose',
      cards: [
        {
          key: 'tradeoff',
          kind: 'decision',
          title: 'Key trade-off',
          body: 'What you gave up, and why it is acceptable.',
          meta: { options: 'Consistency\nAvailability' },
        },
        {
          key: 'risks',
          title: 'Risks and next steps',
          body: 'Monitoring, failure modes, rollout.',
        },
      ],
    },
  ]),
  links: [
    ...chain('functional', 'traffic', 'api', 'data', 'components', 'bottleneck', 'scale'),
    { from: 'non-functional', to: 'storage', relation: 'leads' },
    { from: 'scale', to: 'tradeoff', relation: 'leads' },
    { from: 'bottleneck', to: 'risks', relation: 'leads', dash: 'dashed' },
  ],
};

const behavioral: BoardPreset = {
  id: 'behavioral-star',
  title: 'Behavioral (STAR)',
  description: 'Shape one story as Situation, Task, Action, Result, then reflect.',
  category: 'Interview',
  keywords: ['star', 'story', 'leadership', 'soft skills', 'competency'],
  ...lanes([
    {
      key: 'situation',
      title: 'Situation',
      label: 'S',
      color: 'sky',
      cards: [
        {
          key: 'context',
          title: 'Context',
          body: 'Team, product, timeline. One or two sentences.',
        },
      ],
    },
    {
      key: 'task',
      title: 'Task',
      label: 'T',
      color: 'lavender',
      cards: [{ key: 'goal', title: 'Your goal', body: 'What were you responsible for?' }],
    },
    {
      key: 'action',
      title: 'Action',
      label: 'A',
      color: 'mint',
      cards: [
        { key: 'steps', title: 'What you did', body: 'Use “I”, not “we”. Two or three key steps.' },
        {
          key: 'conflict',
          kind: 'question',
          title: 'Hard moment',
          body: 'What pushback or setback did you handle?',
        },
      ],
    },
    {
      key: 'result',
      title: 'Result',
      label: 'R',
      color: 'amber',
      cards: [
        {
          key: 'impact',
          kind: 'metric',
          title: 'Impact',
          body: 'A number if you have one.',
          meta: { tier: 'kpi', agg: 'manual' },
        },
      ],
    },
    {
      key: 'reflect',
      title: 'Reflection',
      color: 'rose',
      cards: [
        { key: 'learned', title: 'What you learned', body: 'What would you do differently?' },
      ],
    },
  ]),
  links: [...chain('context', 'goal', 'steps', 'impact', 'learned'), ...chain('steps', 'conflict')],
};

/**
 * Hiring evidence as a metrics tree (the metric card's evidence-tree mode):
 * notes back the round scores, round scores roll up into weighted rubric
 * criteria, and the criteria into one hire signal. Scores are out of 4; the
 * criteria and the hire signal compute themselves from their inputs.
 */
const hiringTree: BoardPreset = (() => {
  const SCORE = { scale: 4, goal: 3 };
  const inputs: CardSpec[] = [
    { key: 'coding', title: 'Coding round', body: 'Problem solving and code quality.', value: 3.5 },
    { key: 'design', title: 'System design', body: 'Breadth, depth and trade-offs.', value: 3 },
    { key: 'communication', title: 'Communication', body: 'Clarity and listening.', value: 4 },
    { key: 'collab', title: 'Collaboration', body: 'Pairing, feedback, ownership.', value: 3 },
    { key: 'leveling', title: 'Scope and leveling', body: 'Evidence for the level.', value: 3 },
  ].map(({ value, ...card }) => ({
    ...card,
    kind: 'metric' as const,
    color: 'sky' as const,
    meta: { tier: 'input', agg: 'manual', value, ...SCORE },
  }));
  const criteria: CardSpec[] = [
    { key: 'technical', title: 'Technical bar', body: 'Coding and design together.' },
    { key: 'teamwork', title: 'Works well with others', body: 'How they communicate.' },
    { key: 'level', title: 'Level fit', body: 'Scope matches the role.' },
  ].map((card) => ({
    ...card,
    kind: 'metric' as const,
    color: 'lavender' as const,
    meta: { tier: 'criterion', agg: 'score', ...SCORE },
  }));
  const layout = lanes([
    {
      key: 'evidence',
      title: 'Evidence',
      label: 'Notes',
      color: 'sun',
      description: 'Concrete moments from the rounds, linked to the score they back.',
      cards: [
        {
          key: 'strong',
          title: 'Clean decomposition',
          body: 'Split the problem before coding and named the invariant.',
        },
        {
          key: 'gap',
          title: 'Missed an edge case',
          body: 'Empty input broke the first version; fixed when prompted.',
        },
      ],
    },
    {
      key: 'signals',
      title: 'Interview signals',
      label: 'Inputs',
      color: 'sky',
      description: 'One card per round: the average interviewer score out of 4.',
      cards: inputs,
    },
    {
      key: 'criteria',
      title: 'Hiring criteria',
      label: 'Criteria',
      color: 'lavender',
      description: 'Each criterion is the weighted score of the rounds that feed it.',
      cards: criteria,
    },
    {
      key: 'decision',
      title: 'Decision',
      label: 'North star',
      color: 'mint',
      cards: [
        {
          key: 'hire',
          kind: 'metric',
          title: 'Hire signal',
          body: 'Bar: 3 out of 4 on the weighted criteria.',
          color: 'mint',
          priority: true,
          meta: { tier: 'north-star', agg: 'score', ...SCORE },
        },
        {
          key: 'call',
          kind: 'decision',
          title: 'Hiring call',
          body: 'Write the deciding evidence here.',
          meta: { options: 'Strong hire\nHire\nNo hire\nStrong no hire' },
        },
      ],
    },
  ]);
  const weighted = (from: string, to: string, weight: number): BlueprintLink => ({
    from,
    to,
    relation: 'supports',
    weight,
  });
  return {
    id: 'hiring-evidence-tree',
    title: 'Hiring decision evidence tree',
    description:
      'Evidence backs round scores, which roll up into weighted criteria and one hire signal.',
    category: 'Hiring',
    keywords: ['metrics tree', 'kpi', 'north star', 'scorecard', 'rubric', 'weights', 'evidence'],
    ...layout,
    links: [
      { from: 'strong', to: 'coding', relation: 'supports' },
      { from: 'gap', to: 'coding', relation: 'blocks' },
      weighted('coding', 'technical', 0.6),
      weighted('design', 'technical', 0.4),
      weighted('communication', 'teamwork', 0.6),
      weighted('collab', 'teamwork', 0.4),
      weighted('design', 'level', 0.3),
      weighted('leveling', 'level', 0.7),
      weighted('technical', 'hire', 0.5),
      weighted('teamwork', 'hire', 0.3),
      weighted('level', 'hire', 0.2),
      { from: 'hire', to: 'call', relation: 'leads' },
    ],
  };
})();

const debrief: BoardPreset = {
  id: 'debrief-calibration',
  title: 'Debrief and calibration',
  description: 'Independent scores first, then evidence, disagreements and one decision.',
  category: 'Hiring',
  keywords: ['hiring committee', 'panel', 'feedback', 'bias', 'calibrate'],
  ...lanes([
    {
      key: 'scores',
      title: 'Independent scores',
      label: 'Before talking',
      color: 'sky',
      description: 'Each interviewer posts a score before anyone discusses.',
      cols: 2,
      cards: [
        { key: 'round-1', title: 'Round 1 · Coding', body: 'Score and one-line reason.' },
        { key: 'round-2', title: 'Round 2 · Design', body: 'Score and one-line reason.' },
        { key: 'round-3', title: 'Round 3 · Behavioral', body: 'Score and one-line reason.' },
        { key: 'round-4', title: 'Round 4 · Hiring manager', body: 'Score and one-line reason.' },
      ],
    },
    {
      key: 'evidence',
      title: 'Evidence',
      color: 'mint',
      cards: [
        {
          key: 'strengths',
          title: 'Strengths',
          body: 'Specific moments, not impressions.',
          color: 'mint',
        },
        {
          key: 'concerns',
          title: 'Concerns',
          body: 'Specific moments, not impressions.',
          color: 'rose',
        },
      ],
    },
    {
      key: 'discuss',
      title: 'Calibrate',
      color: 'lavender',
      cards: [
        {
          key: 'disagree',
          kind: 'question',
          title: 'Where do we disagree?',
          body: 'Compare evidence, not conclusions.',
        },
        {
          key: 'change-mind',
          kind: 'question',
          title: 'What would change your mind?',
        },
      ],
    },
    {
      key: 'outcome',
      title: 'Decision',
      color: 'amber',
      cards: [
        {
          key: 'verdict',
          kind: 'decision',
          title: 'Panel decision',
          body: 'Record the reason and the level.',
          meta: { options: 'Strong hire\nHire\nNo hire\nStrong no hire' },
        },
      ],
    },
  ]),
  links: [
    { from: 'round-1', to: 'strengths', relation: 'supports' },
    { from: 'round-3', to: 'concerns', relation: 'supports' },
    { from: 'strengths', to: 'disagree', relation: 'leads' },
    { from: 'concerns', to: 'disagree', relation: 'leads' },
    { from: 'disagree', to: 'change-mind', relation: 'leads' },
    { from: 'change-mind', to: 'verdict', relation: 'leads' },
  ],
};

const retro: BoardPreset = {
  id: 'retro',
  title: 'Retro',
  description: 'What went well, what to improve, ideas, and owned action items.',
  category: 'Team',
  keywords: ['retrospective', 'sprint', 'agile', 'lessons learned'],
  ...lanes([
    {
      key: 'well',
      title: 'Went well',
      color: 'mint',
      cards: [
        { key: 'well-1', title: 'Shipped on time', color: 'mint' },
        { key: 'well-2', title: 'Pairing helped', color: 'mint' },
      ],
    },
    {
      key: 'improve',
      title: 'To improve',
      color: 'rose',
      cards: [
        { key: 'improve-1', title: 'Late reviews', color: 'rose' },
        { key: 'improve-2', title: 'Flaky tests', color: 'rose' },
      ],
    },
    {
      key: 'ideas',
      title: 'Ideas',
      color: 'sky',
      cards: [{ key: 'idea-1', title: 'Review rotation', color: 'sky' }],
    },
    {
      key: 'actions',
      title: 'Action items',
      label: 'Owned',
      color: 'amber',
      cards: [
        {
          key: 'action-1',
          title: 'Set up a review rotation',
          body: 'Owner and due date.',
          color: 'amber',
          tags: ['action'],
        },
      ],
    },
  ]),
  links: [
    { from: 'improve-1', to: 'idea-1', relation: 'answers' },
    { from: 'idea-1', to: 'action-1', relation: 'leads' },
  ],
};

const brainstorm: BoardPreset = (() => {
  const layout = lanes(
    [
      {
        key: 'diverge',
        title: 'Diverge',
        label: 'Quantity first',
        color: 'sun',
        cols: 3,
        cards: (['sun', 'sky', 'mint', 'rose', 'lavender', 'amber'] as const).map(
          (color, index) => ({ key: `idea-${index + 1}`, title: `Idea ${index + 1}`, color }),
        ),
      },
      {
        key: 'converge',
        title: 'Converge',
        label: 'Vote and pick',
        color: 'mint',
        cards: [
          {
            key: 'pick',
            kind: 'decision',
            title: 'Top picks',
            body: 'Vote, then record the two strongest ideas.',
          },
          { key: 'experiment', title: 'Next experiment', body: 'Smallest test of the top pick.' },
        ],
      },
    ],
    { x: 320 },
  );
  return {
    id: 'brainstorm',
    title: 'Brainstorm',
    description: 'One prompt, a wall of ideas, then vote and pick an experiment.',
    category: 'Thinking',
    keywords: ['ideation', 'how might we', 'workshop', 'ideas'],
    sections: layout.sections,
    notes: [
      {
        key: 'prompt',
        kind: 'question',
        title: 'How might we …?',
        body: 'Write the prompt everyone answers.',
        shape: 'pill',
        x: 0,
        y: 200,
      },
      ...layout.notes,
    ],
    links: [
      { from: 'prompt', to: 'idea-1', relation: 'leads' },
      { from: 'pick', to: 'experiment', relation: 'leads' },
    ],
  };
})();

const mindMap: BoardPreset = (() => {
  const branches = [
    { key: 'branch-1', title: 'Branch one', color: 'sky', x: -400, y: -230 },
    { key: 'branch-2', title: 'Branch two', color: 'mint', x: 400, y: -230 },
    { key: 'branch-3', title: 'Branch three', color: 'rose', x: -400, y: 230 },
    { key: 'branch-4', title: 'Branch four', color: 'lavender', x: 400, y: 230 },
  ] as const;
  const notes: BlueprintNote[] = [
    {
      key: 'center',
      kind: 'idea',
      title: 'Central topic',
      body: 'The one idea everything grows from.',
      color: 'sun',
      shape: 'pill',
      x: 0,
      y: 0,
    },
  ];
  const links: BlueprintLink[] = [];
  for (const branch of branches) {
    notes.push({
      key: branch.key,
      kind: 'idea',
      title: branch.title,
      color: branch.color,
      x: branch.x,
      y: branch.y,
    });
    links.push({ from: 'center', to: branch.key });
    const leafX = branch.x < 0 ? branch.x - 340 : branch.x + 340;
    [-104, 104].forEach((offset, index) => {
      const key = `${branch.key}-leaf-${index + 1}`;
      notes.push({
        key,
        kind: 'idea',
        title: `Detail ${index + 1}`,
        color: branch.color,
        x: leafX,
        y: branch.y + offset,
      });
      links.push({ from: branch.key, to: key, dash: 'dashed' });
    });
  }
  return {
    id: 'mind-map',
    title: 'Mind map',
    description: 'A central topic with four branches and their details.',
    category: 'Thinking',
    keywords: ['radial', 'concept map', 'topics', 'notes'],
    sections: [],
    notes,
    links,
  };
})();

const decisionMatrix: BoardPreset = {
  id: 'decision-matrix',
  title: 'Decision matrix',
  description: 'Weighted criteria, scored options and one recorded decision.',
  category: 'Thinking',
  keywords: ['trade-off', 'weighted', 'scoring', 'options', 'compare'],
  ...lanes([
    {
      key: 'criteria',
      title: 'Criteria',
      label: 'Weights',
      color: 'lavender',
      description: 'Weights add up to 100%.',
      cards: [
        {
          key: 'impact',
          kind: 'metric',
          title: 'Impact',
          meta: { tier: 'input', agg: 'manual', value: 50, unit: '%' },
        },
        {
          key: 'effort',
          kind: 'metric',
          title: 'Effort',
          meta: { tier: 'input', agg: 'manual', value: 30, unit: '%' },
        },
        {
          key: 'risk',
          kind: 'metric',
          title: 'Risk',
          meta: { tier: 'input', agg: 'manual', value: 20, unit: '%' },
        },
      ],
    },
    {
      key: 'options',
      title: 'Options',
      label: 'Score 1–5',
      color: 'sky',
      cards: [
        { key: 'option-a', title: 'Option A', body: 'Impact 4 · Effort 2 · Risk 3' },
        { key: 'option-b', title: 'Option B', body: 'Impact 3 · Effort 4 · Risk 4' },
        { key: 'option-c', title: 'Option C', body: 'Impact 5 · Effort 1 · Risk 2' },
      ],
    },
    {
      key: 'choose',
      title: 'Decision',
      color: 'mint',
      cards: [
        {
          key: 'decision',
          kind: 'decision',
          title: 'Chosen option',
          body: 'Why it wins and what we accept by choosing it.',
          meta: { options: 'Option A\nOption B\nOption C' },
        },
      ],
    },
  ]),
  links: [
    { from: 'option-a', to: 'decision', relation: 'supports', weight: 0.6 },
    { from: 'option-b', to: 'decision', relation: 'supports', weight: 0.3 },
    { from: 'option-c', to: 'decision', relation: 'supports', weight: 0.8 },
  ],
};

const problemSolving: BoardPreset = {
  id: 'problem-solving',
  title: 'Problem solving',
  description: 'Understand → plan → code → test, for practice on any problem.',
  category: 'Interview',
  keywords: ['practice', 'polya', 'algorithm', 'steps', 'study'],
  ...lanes([
    {
      key: 'understand',
      title: 'Understand',
      color: 'sky',
      cards: [
        {
          key: 'asked',
          kind: 'question',
          title: 'What is asked?',
          body: 'Restate it in one line.',
        },
        { key: 'io', title: 'Inputs and outputs', body: 'Types, ranges, constraints.' },
      ],
    },
    {
      key: 'plan',
      title: 'Plan',
      color: 'lavender',
      cards: [
        { key: 'pattern', title: 'Pattern', body: 'Which known pattern fits? Why?' },
        { key: 'pseudo', title: 'Pseudocode', body: 'Steps before syntax.' },
      ],
    },
    {
      key: 'code',
      title: 'Code',
      color: 'mint',
      cards: [{ key: 'impl', kind: 'code', title: 'Implementation', language: 'python' }],
    },
    {
      key: 'test',
      title: 'Test',
      color: 'amber',
      cards: [
        { key: 'edges', kind: 'question', title: 'Edge cases', body: 'Empty, one item, extremes.' },
        { key: 'cost', title: 'Complexity', body: 'Time: O(?)\nSpace: O(?)' },
      ],
    },
  ]),
  links: chain('asked', 'io', 'pattern', 'pseudo', 'impl', 'edges', 'cost'),
};

const studyPlan: BoardPreset = (() => {
  const weeks: [string, string, string[]][] = [
    ['Week 1', 'Foundations', ['Arrays and hashing', 'Two pointers', 'Sliding window']],
    ['Week 2', 'Structures', ['Stacks and queues', 'Linked lists', 'Trees']],
    ['Week 3', 'Search', ['Binary search', 'Graphs: BFS and DFS', 'Heaps']],
    ['Week 4', 'Mastery', ['Dynamic programming', 'Mock interview', 'Review weak spots']],
  ];
  const layout = lanes(
    weeks.map(([title, label, topics], week) => ({
      key: `week-${week + 1}`,
      title,
      label,
      color: (['sky', 'lavender', 'mint', 'amber'] as const)[week]!,
      cards: topics.map((topic, index) => ({
        key: `week-${week + 1}-${index + 1}`,
        title: topic,
        body: 'Three problems and one re-solve from memory.',
        tags: [label.toLowerCase()],
        meta: minutes(90),
      })),
    })),
  );
  return {
    id: 'study-plan',
    title: 'Study plan',
    description: 'Four weeks of topics with time estimates, one lane per week.',
    category: 'Planning',
    keywords: ['schedule', 'roadmap', 'learning', 'prep', 'weeks'],
    ...layout,
    links: weeks.slice(1).map((_, week) => ({
      from: `week-${week + 1}-3`,
      to: `week-${week + 2}-1`,
      relation: 'leads' as const,
    })),
  };
})();

const kanban: BoardPreset = {
  id: 'kanban',
  title: 'Kanban',
  description: 'To do, doing and done lanes with card status already set.',
  category: 'Planning',
  keywords: ['tasks', 'board', 'todo', 'workflow', 'project'],
  ...lanes([
    {
      key: 'todo',
      title: 'To do',
      color: 'sky',
      cards: [
        { key: 'todo-1', title: 'Write the plan', status: 'open' },
        { key: 'todo-2', title: 'Book the review', status: 'open' },
      ],
    },
    {
      key: 'doing',
      title: 'Doing',
      label: 'Limit 3',
      color: 'amber',
      cards: [{ key: 'doing-1', title: 'Build the first slice', status: 'working' }],
    },
    {
      key: 'done',
      title: 'Done',
      color: 'mint',
      cards: [{ key: 'done-1', title: 'Agree on scope', status: 'done' }],
    },
  ]),
  links: [],
};

const prosCons: BoardPreset = {
  id: 'pros-cons',
  title: 'Pros and cons',
  description: 'Weigh one proposal: arguments for, against, and the call.',
  category: 'Thinking',
  keywords: ['for and against', 'trade-off', 'argument', 'proposal'],
  ...lanes([
    {
      key: 'proposal',
      title: 'Proposal',
      color: 'sky',
      cards: [{ key: 'idea', title: 'The proposal', body: 'One sentence.' }],
    },
    {
      key: 'pros',
      title: 'Pros',
      color: 'mint',
      cards: [
        { key: 'pro-1', title: 'Pro', color: 'mint' },
        { key: 'pro-2', title: 'Pro', color: 'mint' },
      ],
    },
    {
      key: 'cons',
      title: 'Cons',
      color: 'rose',
      cards: [
        { key: 'con-1', title: 'Con', color: 'rose' },
        { key: 'con-2', title: 'Con', color: 'rose' },
      ],
    },
    {
      key: 'call',
      title: 'Call',
      color: 'amber',
      cards: [
        {
          key: 'verdict',
          kind: 'decision',
          title: 'Go or no go',
          meta: { options: 'Go\nNo go\nNeeds more data' },
        },
      ],
    },
  ]),
  links: [
    { from: 'idea', to: 'pro-1', relation: 'supports' },
    { from: 'idea', to: 'con-1', relation: 'blocks' },
    { from: 'pro-1', to: 'verdict', relation: 'supports' },
    { from: 'con-1', to: 'verdict', relation: 'blocks' },
  ],
};

/**
 * The interview room: shared problem, code, sketch and notes the room works
 * together on. Setup, plan, scorecard and debrief are in the mode dock.
 */
const interviewRoom: BoardPreset = {
  id: 'interview-room',
  title: 'Interview room',
  description:
    'Collaborate on problem, code, sketch and shared notes. Setup, launch, questions and debrief forms open from the mode dock.',
  category: 'Interview',
  keywords: ['interview', 'studio', 'scorecard', 'rubric', 'debrief', 'candidate', 'room'],
  ...lanes(
    [
      {
        key: 'context',
        title: 'Context & problem',
        label: 'Shared',
        color: 'sky',
        description: 'Problem description and key invariants shared with the candidate.',
        cols: 1,
        cards: [
          {
            key: 'problem',
            title: 'Problem statement',
            body: 'Define inputs, outputs, constraints, and edge cases to clarify before coding.',
            color: 'sky',
            width: 360,
            height: 220,
          },
          {
            key: 'approach',
            title: 'Approach & invariants',
            body: 'Talk through algorithm choices, time/space complexity targets, and trade-offs.',
            color: 'sky',
            width: 360,
            height: 180,
          },
        ],
      },
      {
        key: 'workspace',
        title: 'Live workspace',
        label: 'Code & sketch',
        color: 'mint',
        description: 'Code and whiteboard together in real time.',
        cols: 2,
        cards: [
          {
            key: 'code',
            kind: 'code',
            title: 'Candidate code',
            language: 'python',
            body: 'def solve(nums):\n    # talk through the approach as you go\n    pass\n',
            width: 480,
            height: 420,
          },
          { key: 'sketch', kind: 'whiteboard', title: 'Whiteboard', width: 420, height: 420 },
        ],
      },
      {
        key: 'notes',
        title: 'Shared notes',
        label: 'Wrap-up',
        color: 'amber',
        description: 'Test cases, discussion notes, and next steps the room can see.',
        cols: 1,
        cards: [
          {
            key: 'test-cases',
            title: 'Test cases & edge cases',
            body: '- Normal case:\n- Empty / single item:\n- Boundary values:',
            color: 'amber',
            width: 340,
            height: 200,
          },
          {
            key: 'next-steps',
            title: 'Wrap-up & next steps',
            body: 'Candidate questions, loop follow-ups, and wrap-up notes.',
            color: 'amber',
            width: 340,
            height: 180,
          },
        ],
      },
    ],
    { direction: 'column' },
  ),
  links: [
    { from: 'problem', to: 'approach', relation: 'leads' },
    { from: 'approach', to: 'code', relation: 'leads' },
  ],
};

const famousSystemDesignPresets: BoardPreset[] = SYSTEM_DESIGN_TEMPLATES.map(
  (spec: SystemDesignTemplateSpec): BoardPreset => ({
    id: `system-design-${spec.id}`,
    title: `System design: ${spec.name}`,
    description: `${spec.subtitle}. Reference architecture with pre-built components, zones, and data-flow arrows.`,
    category: 'Interview',
    keywords: ['architecture', 'reference', 'diagram', spec.id, spec.name.toLowerCase()],
    ...lanes([
      {
        key: 'scope',
        title: 'Requirements & scale',
        label: 'Step 1',
        color: 'sky',
        cards: [
          {
            key: 'reqs',
            kind: 'problem',
            title: `${spec.name} requirements`,
            body: spec.requirements.map((r) => `- ${r}`).join('\n'),
          },
          {
            key: 'scale',
            kind: 'idea',
            title: 'Scale & SLO targets',
            body: spec.keyMetrics,
          },
        ],
      },
      {
        key: 'diagram',
        title: 'Architecture diagram',
        label: 'Step 2',
        color: 'mint',
        cards: [
          {
            key: 'whiteboard',
            kind: 'whiteboard',
            title: `${spec.name} architecture`,
            width: 720,
            height: 520,
            strokes: [...spec.strokes],
            meta: {
              sysElements: JSON.stringify(spec.elements),
            },
          },
        ],
      },
      {
        key: 'deep-dive',
        title: 'Trade-offs & bottlenecks',
        label: 'Step 3',
        color: 'amber',
        cards: [
          {
            key: 'tradeoffs',
            kind: 'decision',
            title: 'Key design trade-offs',
            body: spec.tradeoffs.map((t) => `- ${t}`).join('\n'),
          },
        ],
      },
    ]),
    links: [
      { from: 'reqs', to: 'whiteboard', relation: 'leads' },
      { from: 'whiteboard', to: 'tradeoffs', relation: 'leads' },
    ],
  }),
);

const videoProduction: BoardPreset = {
  id: 'video-production',
  title: 'Video production',
  description: 'Connect the audience promise, story beats, visual references and publish plan.',
  category: 'Video',
  keywords: ['video', 'youtube', 'script', 'teleprompter', 'creation'],
  sections: [],
  notes: [
    {
      key: 'idea',
      kind: 'idea',
      title: 'Audience promise',
      body: 'Who is this for, and what will they learn?',
      color: 'sun',
      meta: { creativeStage: 'idea' },
      x: 0,
      y: 0,
    },
    {
      key: 'beats',
      kind: 'doc',
      title: 'Story beats',
      body: 'Hook → problem → insight → demonstration → close',
      color: 'sky',
      meta: { creativeStage: 'outline' },
      x: 360,
      y: 0,
    },
    {
      key: 'visual',
      kind: 'image',
      title: 'Visual reference',
      color: 'lavender',
      meta: { creativeStage: 'visual' },
      x: 760,
      y: 0,
    },
    {
      key: 'publish',
      kind: 'doc',
      title: 'Publish checklist',
      body: 'Title, description, chapters, captions, thumbnail',
      color: 'mint',
      meta: { creativeStage: 'publish' },
      x: 360,
      y: 370,
    },
  ],
  links: [
    { from: 'idea', to: 'beats', relation: 'leads' },
    { from: 'beats', to: 'visual', relation: 'supports' },
    { from: 'beats', to: 'publish', relation: 'leads' },
  ],
};

export const BOARD_PRESETS: readonly BoardPreset[] = [
  videoProduction,
  interviewRoom,
  codingInterview,
  systemDesign,
  ...famousSystemDesignPresets,
  behavioral,
  problemSolving,
  hiringTree,
  debrief,
  retro,
  brainstorm,
  mindMap,
  decisionMatrix,
  prosCons,
  studyPlan,
  kanban,
];
