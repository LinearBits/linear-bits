/**
 * Ideas-board templates as data (Strudel Flow's presets): sections, cards and
 * links in a template-local coordinate space, dropped onto the board around an
 * anchor by `applyBoardBlueprint`. Shared boards (`ideaBoardShare.ts`) use the
 * same blueprint shape, so a template and an imported board land the same way.
 */
import { IDEA_NOTE_LIMIT, IDEA_SECTION_LIMIT, type IdeaNotePreset } from './ideaBoardDocument';
import { BOARD_LINK_MAX } from './ideaSectionActions';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  BOARD_PRESET_CATEGORIES,
  blueprintBounds,
  blueprintCardSize,
  type BlueprintBoard,
  type BlueprintLink,
  type BlueprintNote,
  type BlueprintSection,
  type BoardBlueprint,
  type BoardPreset,
  type BoardPresetCategory,
} from './ideaBoardPresetTypes';
import {
  behavioral,
  codingInterview,
  debrief,
  hiringTree,
  systemDesign,
} from './ideaBoardPresetsInterview';
import {
  brainstorm,
  decisionMatrix,
  kanban,
  mindMap,
  problemSolving,
  prosCons,
  retro,
  studyPlan,
} from './ideaBoardPresetsWorkflow';
import {
  famousSystemDesignPresets,
  interviewRoom,
  videoProduction,
} from './ideaBoardPresetsStudio';

export {
  BOARD_PRESET_CATEGORIES,
  blueprintBounds,
  blueprintCardSize,
  type BlueprintBoard,
  type BlueprintLink,
  type BlueprintNote,
  type BlueprintSection,
  type BoardBlueprint,
  type BoardPreset,
  type BoardPresetCategory,
};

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
