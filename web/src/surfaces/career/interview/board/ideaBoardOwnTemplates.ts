/**
 * A board, or part of one, as the person's own template: the layout and the
 * words, without who worked on it, what they answered or what they uploaded.
 */
import { parseDraftRaw } from '@linearbits/draft-editor/raw';
import { TEMPLATE_MAX_BYTES, storedBytes } from '@/lib/templates/templateLibraryState';
import type { IdeaBoardSnapshot, IdeaNote } from './ideaBoardDocument';
import type { IdeaNoteMeta } from './ideaBoardDocumentTypes';
import {
  blueprintBounds,
  type BlueprintNote,
  type BoardBlueprint,
  type BoardPreset,
} from './ideaBoardPresets';
import { toKeyedSharedBoard } from './ideaBoardShare';
import { sanitizeSharedBoard } from './ideaBoardShareSanitize';

type BoardContent = Pick<IdeaBoardSnapshot, 'notes' | 'sections' | 'links'>;

export interface BoardTemplateSource {
  readonly content: BoardContent;
  /** Set when only part of the board is meant: the selected cards and sections. */
  readonly selection?:
    { readonly noteIds: readonly string[]; readonly sectionIds: readonly string[] } | undefined;
  readonly title: string;
}

export interface BoardTemplatePart {
  readonly key: string;
  readonly label: string;
  readonly cards: number;
}

export interface BoardTemplateSnapshot {
  readonly blueprint: BoardBlueprint;
  /** Things that stayed behind, in words for the person. */
  readonly leftOut: readonly string[];
}

/** Everything around the board itself: the name, the ids and the dates. */
const ENVELOPE_BYTES = 1_000;
const BLUEPRINT_MAX_BYTES = TEMPLATE_MAX_BYTES - ENVELOPE_BYTES;
/** Shared boards clamp coordinates to 10,000 either side of the middle. */
const MAX_SPREAD = 20_000;
const LOOSE = 'loose';

/** Answers, runs, live sessions and one screen's view of a card. */
const PERSONAL_META: ReadonlySet<string> = new Set([
  'owner',
  'session',
  'sessionBy',
  'locked',
  'revealedToCandidate',
  'lastRun',
  'history',
  'solvedAt',
  'timedAt',
  'askedAt',
  'choice',
  'decidedAt',
  'recall',
  'recallAt',
  'nodeComments',
  'muted',
  'pin',
  'maximized',
  'prevWidth',
  'prevHeight',
]);

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function templateMeta(meta: IdeaNoteMeta): IdeaNoteMeta | undefined {
  const kept = Object.entries(meta).filter(
    ([key, value]) =>
      !PERSONAL_META.has(key) &&
      !key.startsWith('drill') &&
      !key.startsWith('row-cnc-') &&
      // A ticked row is progress; a row holding text is part of the card.
      !(key.startsWith('row-') && typeof value === 'boolean'),
  );
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/** Draft documents are bulky; one with no styling says no more than the plain text. */
function isStyled(rich: string): boolean {
  const raw = parseDraftRaw(rich);
  if (!raw) return false;
  return raw.blocks.some(
    (block) =>
      block.type !== 'unstyled' ||
      block.inlineStyleRanges.length > 0 ||
      block.entityRanges.length > 0,
  );
}

function templateNote(note: BlueprintNote, dx: number, dy: number): BlueprintNote {
  const { assignee: _assignee, status: _status, meta, rich, ...rest } = note;
  const out: BlueprintNote = { ...rest, x: Math.round(note.x - dx), y: Math.round(note.y - dy) };
  const cleaned = meta && templateMeta(meta);
  if (cleaned) out.meta = cleaned;
  if (rich && isStyled(rich)) out.rich = rich;
  if (meta?.maximized === true) {
    if (typeof meta.prevWidth === 'number') out.width = meta.prevWidth;
    else delete out.width;
    if (typeof meta.prevHeight === 'number') out.height = meta.prevHeight;
    else delete out.height;
  }
  return out;
}

/** Interviewer panels carry no words, only which panel they are, so they may stay. */
function withInterviewPanels(content: BoardContent): BoardContent {
  const notes = content.notes.map((note) =>
    note.kind === 'interview' && note.visibility === 'host'
      ? { ...note, visibility: undefined }
      : note,
  );
  const sections = content.sections.map((section) => {
    const members = notes.filter((note) => note.sectionId === section.id);
    return section.visibility === 'host' &&
      members.length > 0 &&
      members.every((note) => !note.visibility)
      ? { ...section, visibility: undefined }
      : section;
  });
  return { ...content, notes, sections };
}

function scoped({ content, selection }: BoardTemplateSource): BoardContent {
  if (!selection) return content;
  const noteIds = new Set(selection.noteIds);
  const sectionIds = new Set(selection.sectionIds);
  return {
    sections: content.sections.filter((section) => sectionIds.has(section.id)),
    notes: content.notes.filter(
      (note) => noteIds.has(note.id) || (!!note.sectionId && sectionIds.has(note.sectionId)),
    ),
    links: content.links,
  };
}

const visibleNotes = (content: BoardContent) => content.notes.filter((note) => !note.visibility);

/** Why this board has nothing to save, or null when it has. */
export function boardTemplateRefusal(source: BoardTemplateSource): string | null {
  const all = scoped(source);
  if (!all.notes.length && !all.sections.length)
    return 'There is nothing here to save yet. Add a card or a section first.';
  const content = withInterviewPanels(all);
  if (!visibleNotes(content).length && !content.sections.some((section) => !section.visibility))
    return 'Everything here is private or for the host only, so it stays off templates. Share a card with the board first.';
  return null;
}

/** The sections, and the cards outside them, that can go into the template. */
export function boardTemplateParts(source: BoardTemplateSource): BoardTemplatePart[] {
  const content = withInterviewPanels(scoped(source));
  const notes = visibleNotes(content);
  const sections = content.sections.filter((section) => !section.visibility);
  const known = new Set(sections.map((section) => section.id));
  const parts = sections.map((section) => ({
    key: section.id,
    label: section.title.trim() || 'Untitled section',
    cards: notes.filter((note) => note.sectionId === section.id).length,
  }));
  const loose = notes.filter((note) => !note.sectionId || !known.has(note.sectionId)).length;
  if (loose)
    parts.push({
      key: LOOSE,
      label: sections.length ? 'Cards outside a section' : 'Cards',
      cards: loose,
    });
  return parts;
}

const hasUpload = (note: IdeaNote) =>
  note.media.startsWith('data:') || note.blocksJson.includes('"data:');

/**
 * The clean copy of the chosen parts. Throws an `Error` with words for the
 * person when it would not fit or would not come back the same.
 */
export function boardTemplateSnapshot(
  source: BoardTemplateSource,
  keys: readonly string[],
): BoardTemplateSnapshot {
  const content = withInterviewPanels(scoped(source));
  const chosen = new Set(keys);
  const known = new Set(
    content.sections.filter((section) => !section.visibility).map((section) => section.id),
  );
  const picked: BoardContent = {
    sections: content.sections.filter((section) => chosen.has(section.id)),
    notes: content.notes.filter((note) =>
      chosen.has(note.sectionId && known.has(note.sectionId) ? note.sectionId : LOOSE),
    ),
    links: content.links,
  };
  const { sections, notes, links } = toKeyedSharedBoard(picked, {
    keepInterviewCards: true,
    pages: true,
  }).board;
  const bounds = blueprintBounds({ sections, notes, links });
  if (!bounds) throw new Error('There is nothing here to save yet. Add a card or a section first.');
  if (Math.max(bounds.width, bounds.height) > MAX_SPREAD)
    throw new Error('These cards are too far apart for one template. Keep fewer sections.');
  const dx = bounds.x + bounds.width / 2;
  const dy = bounds.y + bounds.height / 2;
  const blueprint: BoardBlueprint = {
    sections: sections.map((section) => ({
      ...section,
      x: Math.round(section.x - dx),
      y: Math.round(section.y - dy),
    })),
    notes: notes.map((note) => templateNote(note, dx, dy)),
    links,
  };
  const size = storedBytes(blueprint);
  if (size > BLUEPRINT_MAX_BYTES) {
    const over = Math.ceil((size / BLUEPRINT_MAX_BYTES) * 10) / 10;
    throw new Error(
      `This is ${over} times what a template holds. Keep fewer sections, or shorten long cards and sketches.`,
    );
  }
  const hidden = picked.notes.filter((note) => note.visibility).length;
  const uploads = picked.notes.filter((note) => !note.visibility && hasUpload(note)).length;
  return {
    blueprint,
    leftOut: [
      ...(hidden ? [plural(hidden, 'private card')] : []),
      ...(uploads ? [plural(uploads, 'uploaded picture')] : []),
    ],
  };
}

/**
 * A saved template as a board, checked like any other board from outside: it
 * comes from this account's storage, which another version may have written.
 */
export function readBoardTemplate(
  payload: unknown,
  options: { readonly interviewTools: boolean },
): BoardBlueprint | null {
  if (typeof payload !== 'object' || payload === null) return null;
  return sanitizeSharedBoard(payload, true, { allowInterview: options.interviewTools });
}

/** What the gallery hands to the board: a built-in template or one of the person's own. */
export type BoardTemplatePick = Pick<BoardPreset, 'title'> & BoardBlueprint;
