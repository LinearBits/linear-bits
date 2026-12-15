import * as Y from 'yjs';
import { plainTextFromBlocks } from '@linearbits/block-editor/serialize';
import type { Block } from '@linearbits/block-editor/types';
import { draftRawPlainText, isDraftRaw } from '@linearbits/draft-editor/raw';
import { computeStrokeSignature } from '@/lib/canvas/ideaSketchBasics';
import {
  cardSize,
  color,
  finite,
  IDEA_NOTE_LIMIT,
  IDEA_PAGE_LIMIT,
  IDEA_RICH_LIMIT,
  IDEA_SECTION_LIMIT,
  IDEA_STROKE_LIMIT,
  IDEA_TITLE_LIMIT,
  ideaBoardMaps,
  ideaBodyLimit,
  isIdeaStroke,
  isLockedItem,
  kind,
  noteBlocks,
  parseIdeaTags,
  peerJson,
  readIdeaBoard,
  readMeta,
  REF_ID_LIMIT,
  replaceText,
  safeMedia,
  shape,
  stamp,
  status,
  uid,
  writeMeta,
  type IdeaBoardSnapshot,
  type IdeaNote,
  type IdeaNoteMeta,
  type IdeaNoteMetaPatch,
  type IdeaNotePreset,
  type IdeaSection,
} from './ideaBoardDocumentModel';
import { addIdeaSection, updateIdeaSection } from './ideaBoardDocumentLinks';

export {
  createIdeaBoardReadCache,
  EMPTY_IDEA_BOARD,
  IDEA_CARD_MIN_SIZE,
  IDEA_LINK_RELATIONS,
  IDEA_META_VALUE_LIMIT,
  IDEA_MEDIA_LIMIT,
  IDEA_NOTE_LIMIT,
  IDEA_PAGE_LIMIT,
  IDEA_RICH_LIMIT,
  IDEA_ROW_KEYS,
  IDEA_SECTION_LABEL_LIMIT,
  IDEA_SECTION_LIMIT,
  IDEA_STROKE_LIMIT,
  IDEA_TITLE_LIMIT,
  ideaBoardMaps,
  ideaBodyLimit,
  ideaNoteHasPage,
  ideaRowFlagKey,
  ideaRowValue,
  invalidateIdeaBoardCache,
  isIdeaRowKey,
  isIdeaStroke,
  isLockedItem,
  readIdeaBoard,
  readIdeaLinks,
  readIdeaNote,
  readIdeaSections,
  setIdeaTimer,
  type IdeaBoardReadCache,
  type IdeaBoardSnapshot,
  type IdeaColor,
  type IdeaKind,
  type IdeaLink,
  type IdeaLinkColor,
  type IdeaLinkDash,
  type IdeaLinkMarker,
  type IdeaLinkRelation,
  type IdeaLinkStyle,
  type IdeaNote,
  type IdeaNoteMetaPatch,
  type IdeaNotePreset,
  type IdeaSection,
  type IdeaShape,
  type IdeaStatus,
  type IdeaVisibility,
} from './ideaBoardDocumentModel';

export {
  addIdeaLink,
  addIdeaSection,
  arrangeIdeaBoard,
  canLinkIdeaNotes,
  groupIdeaNotes,
  insertIdeaLink,
  insertIdeaNoteOnLink,
  moveIdeaNotes,
  reconnectIdeaLink,
  removeIdeaItems,
  removeIdeaLink,
  removeIdeaNote,
  removeIdeaNoteBridged,
  removeIdeaSection,
  removeInterviewCardsFromBoard,
  reverseIdeaLink,
  sectionAtPoint,
  styleIdeaLink,
  updateIdeaLink,
  updateIdeaSection,
} from './ideaBoardDocumentLinks';

export function addIdeaNote(
  doc: Y.Doc,
  point: { x: number; y: number },
  author: string,
  sectionId: string | null = null,
  preset: IdeaNotePreset = {},
  /**
   * A fixed id (a study canvas's laid-out cards): two copies that lay the same
   * card out merge into one card instead of two. An existing card is kept.
   */
  fixedId?: string,
): string | undefined {
  const maps = ideaBoardMaps(doc);
  if (fixedId && maps.notes.has(fixedId)) return fixedId;
  if (maps.notes.size >= IDEA_NOTE_LIMIT) return undefined;
  const media = safeMedia(preset.media);
  // An embedded picture is checked against what the room keeps (`setIdeaNoteMedia`).
  if (media.startsWith('data:') && !boardHasRoom(doc, media.length)) return undefined;
  const id = fixedId || uid();
  const note = new Y.Map<unknown>();
  note.set('title', new Y.Text((preset.title || 'New note').slice(0, IDEA_TITLE_LIMIT)));
  // An oversized document is left out whole (cut short it is broken JSON); the body stays.
  const rich =
    typeof preset.rich === 'string' && preset.rich.length <= IDEA_RICH_LIMIT ? preset.rich : '';
  const richPlain = rich ? draftRawPlainText(rich) : '';
  note.set(
    'body',
    new Y.Text((preset.body || richPlain).slice(0, ideaBodyLimit(kind(preset.kind)))),
  );
  if (rich && richPlain) note.set('rich', new Y.Text(rich));
  note.set('color', color(preset.color));
  note.set('kind', kind(preset.kind));
  note.set('status', 'open');
  note.set('assignee', new Y.Text());
  const tagList = preset.tags && preset.tags.length > 0 ? preset.tags.join(', ') : '';
  note.set('tags', new Y.Text(tagList));
  note.set('priority', false);
  note.set('votes', new Y.Map<unknown>());
  note.set('referenceId', (preset.referenceId || '').slice(0, REF_ID_LIMIT));
  note.set('palaceId', (preset.palaceId || '').slice(0, REF_ID_LIMIT));
  if (preset.language) note.set('language', preset.language.slice(0, 40));
  if (preset.shape && preset.shape !== 'card') note.set('shape', shape(preset.shape));
  // Every card starts with its meta map: two peers' first writes to a card
  // without one would each make their own, and one map (with its keys) loses.
  note.set('meta', new Y.Map<unknown>());
  if (media) note.set('media', media);
  if (preset.strokes?.length)
    note.set(
      'strokes',
      Y.Array.from(preset.strokes.filter(isIdeaStroke).slice(0, IDEA_STROKE_LIMIT)),
    );
  note.set('x', finite(point.x));
  note.set('y', finite(point.y));
  if (preset.width && preset.width > 0) note.set('width', cardSize(preset.width)!);
  if (preset.height && preset.height > 0) note.set('height', cardSize(preset.height)!);
  note.set('sectionId', sectionId && maps.sections.has(sectionId) ? sectionId : null);
  note.set('author', author.slice(0, 80));
  note.set('createdAt', stamp());
  doc.transact(() => {
    maps.notes.set(id, note);
    if (preset.meta && Object.keys(preset.meta).length) writeMeta(note, preset.meta);
    if (!rich && preset.blocksJson) updateIdeaNoteBlocks(doc, id, preset.blocksJson);
  });
  return id;
}

export function updateIdeaNote(
  doc: Y.Doc,
  id: string,
  change: Partial<
    Pick<
      IdeaNote,
      | 'title'
      | 'body'
      | 'color'
      | 'kind'
      | 'status'
      | 'assignee'
      | 'tags'
      | 'priority'
      | 'referenceId'
      | 'palaceId'
      | 'language'
      | 'shape'
      | 'x'
      | 'y'
      | 'width'
      | 'height'
      | 'sectionId'
    >
  >,
): void {
  const maps = ideaBoardMaps(doc);
  const note = maps.notes.get(id);
  if (!note) return;
  doc.transact(() => {
    if (change.title !== undefined) {
      let title = note.get('title');
      if (!(title instanceof Y.Text)) {
        title = new Y.Text(typeof title === 'string' ? title : '');
        note.set('title', title);
      }
      replaceText(title as Y.Text, change.title.slice(0, IDEA_TITLE_LIMIT));
    }
    if (change.body !== undefined) {
      let body = note.get('body');
      if (!(body instanceof Y.Text)) {
        body = new Y.Text(typeof body === 'string' ? body : '');
        note.set('body', body);
      }
      replaceText(
        body as Y.Text,
        change.body.slice(0, ideaBodyLimit(kind(change.kind ?? note.get('kind')))),
      );
    }
    if (change.color !== undefined) note.set('color', color(change.color));
    if (change.kind !== undefined) {
      if (kind(change.kind) !== kind(note.get('kind')) && change.referenceId === undefined) {
        note.set('referenceId', '');
        note.set('palaceId', '');
      }
      note.set('kind', kind(change.kind));
    }
    if (change.status !== undefined) note.set('status', status(change.status));
    if (change.priority !== undefined) note.set('priority', change.priority);
    if (change.referenceId !== undefined)
      note.set('referenceId', change.referenceId.slice(0, REF_ID_LIMIT));
    if (change.palaceId !== undefined) note.set('palaceId', change.palaceId.slice(0, REF_ID_LIMIT));
    if (change.language !== undefined) note.set('language', change.language.slice(0, 40));
    if (change.shape !== undefined) note.set('shape', shape(change.shape));
    if (change.assignee !== undefined) {
      let assignee = note.get('assignee');
      if (!(assignee instanceof Y.Text)) {
        assignee = new Y.Text();
        note.set('assignee', assignee);
      }
      replaceText(assignee as Y.Text, change.assignee.trim().slice(0, 80));
    }
    if (change.tags !== undefined) {
      let tags = note.get('tags');
      if (!(tags instanceof Y.Text)) {
        tags = new Y.Text();
        note.set('tags', tags);
      }
      replaceText(tags as Y.Text, parseIdeaTags(change.tags.join(',')).join(', '));
    }
    // A locked card keeps its place and size, whichever path tries to move it.
    const fixed = isLockedItem(note);
    if (change.x !== undefined && !fixed) note.set('x', finite(change.x));
    if (change.y !== undefined && !fixed) note.set('y', finite(change.y));
    if (change.width !== undefined && !fixed) {
      if (change.width && change.width > 0) note.set('width', cardSize(change.width)!);
      else note.delete('width');
    }
    if (change.height !== undefined && !fixed) {
      if (change.height && change.height > 0) note.set('height', cardSize(change.height)!);
      else note.delete('height');
    }
    // A move that did not happen (the card is locked) does not change its section either.
    const moving = change.x !== undefined || change.y !== undefined;
    if (change.sectionId !== undefined && !(fixed && moving))
      note.set(
        'sectionId',
        change.sectionId && maps.sections.has(change.sectionId) ? change.sectionId : null,
      );
  });
}

/** Blocks a page may hold (one per line of a note turned into a page). */
export const IDEA_PAGE_BLOCK_LIMIT = 120;

function parseBlocks(json: string): Block[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length > IDEA_PAGE_BLOCK_LIMIT) return null;
  const next = parsed.filter(
    (block): block is Block =>
      !!block &&
      typeof block.id === 'string' &&
      typeof block.type === 'string' &&
      typeof block.content === 'string',
  );
  if (next.length !== parsed.length || new Set(next.map((block) => block.id)).size !== next.length)
    return null;
  return next;
}

/**
 * Replace a text card's Draft.js content and mirror its plain text into
 * `body` (search, summaries, far zoom). An empty or unparsable document
 * clears the rich field and leaves `body` as it was.
 */
export function updateIdeaNoteRich(doc: Y.Doc, id: string, rawJson: string): void {
  const note = ideaBoardMaps(doc).notes.get(id);
  // Too big is refused whole: a cut-off Draft document is broken JSON, not a shorter note.
  if (!note || rawJson.length > IDEA_RICH_LIMIT) return;
  const raw = rawJson;
  const plain = raw ? draftRawPlainText(raw) : '';
  doc.transact(() => {
    if (!raw || (!plain && !isDraftRaw(raw))) {
      if (note.has('rich')) note.delete('rich');
      return;
    }
    let rich = note.get('rich');
    if (!(rich instanceof Y.Text)) {
      rich = new Y.Text();
      note.set('rich', rich);
    }
    replaceText(rich as Y.Text, raw);
    // The Draft document is now the source of truth; block-editor content
    // written earlier would otherwise keep overriding the plain mirror.
    if (note.has('blocks')) note.delete('blocks');
    if (note.has('blockOrder')) note.delete('blockOrder');
    const body = note.get('body');
    if (body instanceof Y.Text)
      replaceText(body, plain.slice(0, ideaBodyLimit(kind(note.get('kind')))));
  });
}

/**
 * What the room server keeps per board document (`HOCUSPOCUS_MAX_DOCUMENT_BYTES`,
 * 8 MiB by default), less headroom: past it the room stops saving the board.
 */
export const IDEA_BOARD_BYTES_LIMIT = 7_500_000;
/** Below this a page edit is too small to need the size checks. */
const PAGE_CHECK_FROM = 64_000;

/**
 * Whether page `json` may replace card `id`'s page. Growing a page past its
 * cap, or the whole board past what the room keeps, is refused whole; an edit
 * that keeps or shrinks a page (a deletion) always fits.
 */
export function ideaPageFits(doc: Y.Doc, id: string, json: string, baseJson?: string): boolean {
  if (json.length <= PAGE_CHECK_FROM) return true;
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return true;
  const previous = Math.max(baseJson?.length ?? 0, JSON.stringify(noteBlocks(note, id, '')).length);
  if (json.length <= previous) return true;
  if (json.length > IDEA_PAGE_LIMIT) return false;
  return boardHasRoom(doc, json.length - previous);
}

/** Whether the board stays under what the room keeps after growing by `grow` bytes. */
function boardHasRoom(doc: Y.Doc, grow: number): boolean {
  return grow <= 0 || Y.encodeStateAsUpdate(doc).byteLength + grow <= IDEA_BOARD_BYTES_LIMIT;
}

/**
 * False when the page or the board has no room for the edit (nothing is
 * written), so a caller tells the person without measuring the board again.
 */
export function updateIdeaNoteBlocks(
  doc: Y.Doc,
  id: string,
  json: string,
  baseJson?: string,
): boolean {
  const note = ideaBoardMaps(doc).notes.get(id);
  // A code card is written in its own body: a page written to it (a copy's)
  // would replace its code with the page's text cut at 4000 characters.
  if (!note || kind(note.get('kind')) === 'code') return true;
  if (!ideaPageFits(doc, id, json, baseJson)) return false;
  const next = parseBlocks(json);
  const base = baseJson === undefined ? null : parseBlocks(baseJson);
  if (!next || (baseJson !== undefined && !base)) return true;
  doc.transact(() => {
    if (note.has('rich')) note.delete('rich');
    const wasRich =
      note.get('blocks') instanceof Y.Map && note.get('blockOrder') instanceof Y.Array;
    let blocks = note.get('blocks');
    if (!(blocks instanceof Y.Map)) {
      blocks = new Y.Map<unknown>();
      note.set('blocks', blocks);
    }
    let order = note.get('blockOrder');
    if (!(order instanceof Y.Array)) {
      order = new Y.Array<string>();
      note.set('blockOrder', order);
    }
    const map = blocks as Y.Map<unknown>;
    const sequence = order as Y.Array<string>;
    const baseById = new Map(base?.map((block) => [block.id, block]));
    const ids = new Set(next.map((block) => block.id));
    for (const key of map.keys()) {
      if (!ids.has(key) && (!wasRich || !base || baseById.has(key))) map.delete(key);
    }
    for (const block of next) {
      let entry = map.get(block.id);
      const previous = wasRich ? baseById.get(block.id) : undefined;
      if (!entry && previous) continue;
      if (!(entry instanceof Y.Map)) {
        entry = new Y.Map<unknown>();
        (entry as Y.Map<unknown>).set('content', new Y.Text(block.content));
        map.set(block.id, entry);
      }
      const blockMap = entry as Y.Map<unknown>;
      if ((!previous || previous.type !== block.type) && blockMap.get('type') !== block.type)
        blockMap.set('type', block.type);
      const content = blockMap.get('content');
      if ((!previous || previous.content !== block.content) && content instanceof Y.Text)
        replaceText(content, block.content);
      const props = JSON.stringify(block.props ?? {});
      if (
        (!previous || JSON.stringify(previous.props ?? {}) !== props) &&
        peerJson(blockMap.get('props') ?? {}) !== props
      )
        blockMap.set('props', block.props ?? {});
    }
    const nextIds = next.map((block) => block.id).filter((blockId) => map.has(blockId));
    const baseIds = base?.map((block) => block.id) ?? [];
    const orderChanged = !wasRich || !base || nextIds.join('\u0000') !== baseIds.join('\u0000');
    if (orderChanged) {
      const mergedIds = [...nextIds];
      const currentIds = sequence.toArray();
      for (const [index, blockId] of currentIds.entries()) {
        if (baseById.has(blockId) || mergedIds.includes(blockId) || !map.has(blockId)) continue;
        const before = currentIds
          .slice(0, index)
          .reverse()
          .find((candidate) => mergedIds.includes(candidate));
        const after = currentIds
          .slice(index + 1)
          .find((candidate) => mergedIds.includes(candidate));
        const insertion = before
          ? mergedIds.indexOf(before) + 1
          : after
            ? mergedIds.indexOf(after)
            : mergedIds.length;
        mergedIds.splice(insertion, 0, blockId);
      }
      if (sequence.toArray().join('\u0000') !== mergedIds.join('\u0000')) {
        sequence.delete(0, sequence.length);
        sequence.insert(0, mergedIds);
      }
    }
    const plain = plainTextFromBlocks(JSON.stringify(noteBlocks(note, id, ''))).slice(0, 4000);
    const body = note.get('body');
    if (body instanceof Y.Text) replaceText(body, plain);
  });
  return true;
}

export function toggleIdeaVote(doc: Y.Doc, id: string, voterId: string): void {
  if (!voterId) return;
  const key = voterId.slice(0, 160);
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return;
  doc.transact(() => {
    let votes = note.get('votes');
    if (!(votes instanceof Y.Map)) {
      votes = new Y.Map<unknown>();
      note.set('votes', votes);
    }
    const map = votes as Y.Map<unknown>;
    if (map.has(key)) map.delete(key);
    else map.set(key, true);
  });
}

export function duplicateIdeaNote(
  doc: Y.Doc,
  id: string,
  author: string,
  /**
   * This document as the caller has already read it (the board keeps a cached
   * copy), so a duplicate does not re-read every card on every page.
   */
  board: Pick<IdeaBoardSnapshot, 'notes' | 'sections'> = readIdeaBoard(doc),
): string | undefined {
  const original = board.notes.find((note) => note.id === id);
  if (!original || !ideaBoardMaps(doc).notes.has(id)) return undefined;
  // Only the original's page is in the way: cards on other pages are not on screen.
  const page = original.page ?? 'main';
  const onPage = (item: { page?: string | undefined }) => (item.page ?? 'main') === page;
  const snapshot = { notes: board.notes.filter(onPage), sections: board.sections.filter(onPage) };
  const section = snapshot.sections.find((item) => item.id === original.sectionId);
  const free = (x: number, y: number, inside?: IdeaSection) => {
    if (
      inside &&
      (x < inside.x + 20 ||
        y < inside.y + 65 ||
        x + 280 > inside.x + inside.width - 20 ||
        y + 184 > inside.y + inside.height - 20)
    )
      return false;
    if (
      snapshot.notes.some(
        (note) => x < note.x + 300 && x + 300 > note.x && y < note.y + 204 && y + 204 > note.y,
      )
    )
      return false;
    if (
      !inside &&
      snapshot.sections.some(
        (item) =>
          x < item.x + item.width + 20 &&
          x + 300 > item.x &&
          y < item.y + item.height + 20 &&
          y + 204 > item.y,
      )
    )
      return false;
    return true;
  };
  const inSection = section
    ? [
        { x: original.x + 310, y: original.y },
        { x: original.x - 310, y: original.y },
        { x: section.x + 28, y: original.y + 218 },
        { x: section.x + 338, y: original.y + 218 },
      ].find((point) => free(point.x, point.y, section))
    : undefined;
  const base = section
    ? { x: section.x + section.width + 30, y: section.y }
    : { x: original.x + 310, y: original.y };
  const outside = inSection
    ? undefined
    : Array.from({ length: 96 }, (_, index) => ({
        x: base.x + (index % 6) * 310,
        y: base.y + Math.floor(index / 6) * 218,
      })).find((point) => free(point.x, point.y));
  const point = inSection ?? outside;
  if (!point) return undefined;
  const copyId = addIdeaNote(doc, point, author, inSection ? original.sectionId : null, original);
  if (copyId)
    updateIdeaNote(doc, copyId, {
      status: original.status,
      assignee: original.assignee,
      tags: original.tags,
      priority: original.priority,
    });
  // A Draft note copies its rich text through the preset; block content is copied here.
  if (copyId && !original.rich) updateIdeaNoteBlocks(doc, copyId, original.blocksJson);
  return copyId;
}

export type IdeaTemplate = 'problem' | 'room';

export function addIdeaTemplate(
  doc: Y.Doc,
  template: IdeaTemplate,
  point: { x: number; y: number },
  author: string,
): string | undefined {
  const maps = ideaBoardMaps(doc);
  if (maps.sections.size >= IDEA_SECTION_LIMIT || maps.notes.size + 4 > IDEA_NOTE_LIMIT)
    return undefined;
  const cards: IdeaNotePreset[] =
    template === 'problem'
      ? [
          {
            kind: 'problem',
            title: 'Problem and constraints',
            body: 'What is the input, target, and output?',
          },
          {
            kind: 'question',
            title: 'Examples and edge cases',
            body: 'Which cases could break an approach?',
          },
          {
            kind: 'idea',
            title: 'Approach and complexity',
            body: 'Compare ideas and explain the time and space cost.',
          },
          {
            kind: 'decision',
            title: 'Test and agree',
            body: 'Record the chosen approach and test cases.',
          },
        ]
      : [
          {
            kind: 'room',
            title: 'Room and teaching goal',
            body: 'Which problem and example does this scene teach?',
          },
          {
            kind: 'question',
            title: 'Props and cues',
            body: 'What should each visible object make a learner recall?',
          },
          {
            kind: 'idea',
            title: 'Wrong turn and correction',
            body: 'Which tempting mistake should the scene expose?',
          },
          {
            kind: 'decision',
            title: 'Recall check',
            body: 'Can a teammate explain the algorithm from the room alone?',
          },
        ];
  let sectionId: string | undefined;
  doc.transact(() => {
    sectionId = addIdeaSection(doc, point);
    if (!sectionId) return;
    updateIdeaSection(doc, sectionId, {
      title: template === 'problem' ? 'Solve a problem' : 'Review a memory room',
      color: template === 'problem' ? 'sky' : 'mint',
      height: 560,
    });
    cards.forEach((card, index) =>
      addIdeaNote(
        doc,
        { x: point.x + 28 + (index % 2) * 310, y: point.y + 78 + Math.floor(index / 2) * 220 },
        author,
        sectionId!,
        card,
      ),
    );
  });
  return sectionId;
}

/**
 * Transaction origin for bookkeeping writes nobody should undo (a live
 * session code a tool card advertises). The board's undo history only
 * tracks the default origin.
 */
export const UNTRACKED_ORIGIN = 'idea-board:untracked';

export function setIdeaNoteMeta(
  doc: Y.Doc,
  id: string,
  patch: IdeaNoteMetaPatch,
  origin: string | null = null,
): void {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return;
  doc.transact(() => writeMeta(note, patch), origin);
}

/**
 * Atomically read-modify-write a card's metadata within a single Yjs transaction.
 * Ensures concurrent local reads during rapid updates operate on fresh Yjs state.
 */
export function updateIdeaNoteMeta(
  doc: Y.Doc,
  id: string,
  updater: (current: IdeaNoteMeta) => IdeaNoteMetaPatch,
  origin: string | null = null,
): void {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return;
  doc.transact(() => {
    const current = readMeta(note.get('meta'));
    const patch = updater(current);
    writeMeta(note, patch);
  }, origin);
}

/** Image cards: `media` holds the picture; an empty string clears it. */
export function setIdeaNoteMedia(doc: Y.Doc, id: string, media: string): boolean {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return false;
  const next = safeMedia(media);
  if (media && !next) return false;
  // A picture that would push the board past what the room keeps is refused:
  // past it the room stops saving every later edit.
  if (!boardHasRoom(doc, next.length - safeMedia(note.get('media')).length)) return false;
  doc.transact(() => {
    if (next) note.set('media', next);
    else note.delete('media');
  });
  return true;
}

function strokeArray(note: Y.Map<unknown>): Y.Array<string> {
  const existing = note.get('strokes');
  if (existing instanceof Y.Array) return existing as Y.Array<string>;
  const strokes = new Y.Array<string>();
  note.set('strokes', strokes);
  return strokes;
}

export function addIdeaStroke(doc: Y.Doc, id: string, stroke: string): boolean {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note || !isIdeaStroke(stroke)) return false;
  let added = false;
  doc.transact(() => {
    const strokes = strokeArray(note);
    if (strokes.length >= IDEA_STROKE_LIMIT) return;
    strokes.push([stroke]);
    added = true;
  });
  return added;
}

/**
 * Removes strokes by content signature, exact stroke string, or numeric index.
 * Deletes from highest index to lowest in a single transaction to maintain index stability.
 * Returns the count of removed strokes.
 */
export function removeIdeaStrokes(
  doc: Y.Doc,
  id: string,
  targets: readonly (number | string)[],
): number {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note || !targets.length) return 0;

  const targetSignatures = new Set<string>();
  const targetIndices = new Set<number>();

  for (const t of targets) {
    if (typeof t === 'number') {
      if (Number.isInteger(t) && t >= 0) targetIndices.add(t);
    } else if (typeof t === 'string' && t.length > 0) {
      targetSignatures.add(t);
    }
  }

  let removedCount = 0;
  doc.transact(() => {
    const strokes = strokeArray(note);
    for (let i = strokes.length - 1; i >= 0; i--) {
      const val = strokes.get(i);
      if (typeof val === 'string') {
        const sig = computeStrokeSignature(val);
        if (targetSignatures.has(sig) || targetSignatures.has(val) || targetIndices.has(i)) {
          strokes.delete(i, 1);
          removedCount++;
        }
      } else if (targetIndices.has(i)) {
        strokes.delete(i, 1);
        removedCount++;
      }
    }
  });

  return removedCount;
}

/**
 * Direct signature-based stroke removal convenience wrapper.
 */
export function removeStrokesBySignatures(
  doc: Y.Doc,
  id: string,
  signatures: readonly string[],
): number {
  return removeIdeaStrokes(doc, id, signatures);
}

export function clearIdeaStrokes(doc: Y.Doc, id: string): void {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return;
  doc.transact(() => {
    const strokes = strokeArray(note);
    if (strokes.length) strokes.delete(0, strokes.length);
  });
}

export function replaceIdeaStrokes(
  doc: Y.Doc,
  id: string,
  nextStrokes: readonly string[],
): boolean {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return false;
  const valid = nextStrokes.filter(isIdeaStroke).slice(0, IDEA_STROKE_LIMIT);
  doc.transact(() => {
    const strokes = strokeArray(note);
    const current = strokes.toArray();
    // Only the strokes that changed are deleted and inserted: two people moving
    // different strokes at once both land, where delete-all + push-all doubled
    // every stroke and undid the other's erase.
    const keep = keptStrokes(current, valid);
    for (let index = current.length - 1; index >= 0; index--)
      if (!keep.kept[index]) strokes.delete(index, 1);
    valid.forEach((stroke, index) => {
      if (!keep.matched[index]) strokes.insert(index, [stroke]);
    });
  });
  return true;
}

/**
 * The longest common subsequence of `current` and `next`: which current
 * strokes stay where they are (`kept`) and which next ones they are (`matched`).
 */
function keptStrokes(
  current: readonly unknown[],
  next: readonly string[],
): { kept: boolean[]; matched: boolean[] } {
  const n = current.length;
  const m = next.length;
  const lengths = new Uint16Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lengths[i * (m + 1) + j] =
        current[i] === next[j]
          ? lengths[(i + 1) * (m + 1) + j + 1]! + 1
          : Math.max(lengths[(i + 1) * (m + 1) + j]!, lengths[i * (m + 1) + j + 1]!);
  const kept = new Array<boolean>(n).fill(false);
  const matched = new Array<boolean>(m).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (current[i] === next[j]) {
      kept[i++] = true;
      matched[j++] = true;
    } else if (lengths[(i + 1) * (m + 1) + j]! >= lengths[i * (m + 1) + j + 1]!) i++;
    else j++;
  }
  return { kept, matched };
}
